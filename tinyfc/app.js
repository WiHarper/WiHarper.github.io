// TinyFC Mission Control (web): status, export and erase for a TinyFC Rev A logger (firmware v3) through an
// ST-Link. A port of the parts of firmware/logger/tools/tinyfc.py and tfc.py it needs; same protocol, same checks.
"use strict";
const { u32, hex8 } = StLink;

// ---- the board (see logger.h, mailbox.h)
const RAM_BASE = 0x20000000, RAM_SIZE = 24 * 1024;
const LOG_MAGIC = 0x10C6E401, MB_MAGIC = 0x584F424D, UID_ADDR = 0x1FFF7550;
const LOG_FIELDS = ["magic", "state", "fault", "slot", "flight", "batt_mv_boot", "vdda_mv_boot", "nonblank0", "nonblank1",
  "trig_source", "pages_written", "imu_samples", "baro_samples", "dropped_pages", "max_queue", "flash_errors",
  "imu_overruns", "max_amag_mg", "recordings", "loop_max_us", "acc_x", "acc_y", "acc_z", "gyro_x", "gyro_y", "gyro_z",
  "p_raw", "t_raw", "batt_mv_now", "live_count", "fw_version", "fw_crc", "fw_size"];
// fields that change only on events, so two quick reads must agree on them (a bad cable can flip bits unseen)
const STABLE = ["magic", "state", "fault", "slot", "flight", "batt_mv_boot", "vdda_mv_boot", "nonblank0", "nonblank1",
  "trig_source", "recordings", "fw_version", "fw_crc", "fw_size"].map(f => LOG_FIELDS.indexOf(f));
const BOOT = 0, ARMED = 1, RECORDING = 2, FINISHING = 3, FULL = 4, BENCH = 5, FAULT = 6;
const STATE_NAMES = ["BOOT", "ARMED", "RECORDING", "FINISHING", "FULL", "BENCH", "FAULT"];
const STATE_HELP = ["checking the flash is blank (about 20 s)", "waiting for launch (3 g for 100 ms)", "recording 120 s",
  "writing the last pages", "both slots used: export, then erase", "",
  "see the fault below"];
const FAULTS = { 1: "IMU did not configure", 2: "barometer did not configure", 3: "flash ID or protection bits wrong",
  5: "flash write error" };
const MAILBOX_STATES = [ARMED, FULL, BENCH, FAULT];
const SLOT_SIZE = 0x1FF800, NUM_SLOTS = 2;
const WINDOW = 8192, HDR = 64;
const CMD_INFO = 1, CMD_READ = 2, CMD_BLANK = 3, CMD_ERASE = 4, ERASE_KEY = 0xE7A5E000;
const MB_FIELDS = ["magic", "req_seq", "cmd", "arg0", "arg1", "key", "done_seq", "status", "r_addr", "r_len", "r_crc32",
  "r_value", "batt_mv", "flash_sr12", "busy_ms", "reserved"];
const MB_STATUS = { 0: "ok", 1: "bad command", 2: "bad arguments", 3: "refused: wrong key", 4: "refused: not on USB 5 V",
  5: "refused: flash protection bits set", 6: "flash timeout", 7: "flash command failed",
  8: "refused: board busy, or not allowed in this mode" };
// board names, from firmware/logger/tools/boards.json
const BOARDS = {
  "007D0040-53465006-20353446": "Eagle", "002B003F-53465006-20353446": "Intrepid",
  "006C0041-53465006-20353446": "Challenger", "003B003F-53465006-20353446": "Antares",
  "00490040-53465006-20353446": "Falcon", "007E0041-53465006-20353446": "Orion",
};
const SPEEDS = [950, 480, 240, 125];  // SWD kHz; steps down after repeated bad blocks

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const i32 = (b, i) => u32(b, i) | 0;
const allFF = b => b.every(x => x === 0xFF);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// ---- app state
const S = {
  link: null, khz: SPEEDS[0], badBlocks: 0, retries: 0,
  uid: null, logAddr: null, mbAddr: null, seq: 0,
  st: null, flash: null, lastFlashState: null,
  busy: null, progress: "", exported: new Set(),  // "uid/slot" exported and checked this session
  partial: new Map(),                              // "uid/slot" -> bytes downloaded so far (resume after a drop)
  confirm: null,                                   // pending erase confirmation
  error: "",
};

// ---- low level: SWD reads/writes that reconnect once if the session dropped
async function ensureSwd() {
  if (S.link.swd) return;
  await S.link.connect(S.khz);
}
async function rd(addr, len) { await ensureSwd(); return S.link.read(addr, len); }
async function wr(addr, v) { await ensureSwd(); return S.link.write32(addr, v); }

// the board ID, read so a bad cable can't give a wrong one: two reads must match and the wafer lot number
// (bytes 5-11, ASCII in ST's ID layout) must be printable. Same rule as read_uid() in tinyfc.py.
async function readUid() {
  for (let i = 0; i < 3; i++) {
    const a = await rd(UID_ADDR, 12), b = await rd(UID_ADDR, 12);
    if (same(a, b) && a.slice(5, 12).every(c => c >= 0x20 && c <= 0x7E)) return [0, 4, 8].map(k => hex8(u32(a, k))).join("-");
  }
  throw new Error("board ID read back garbled 3 times running (check the wiring)");
}

function findMagic(ram, magic) {
  for (let i = 0; i + 4 <= ram.length; i += 4) if (u32(ram, i) === magic) return RAM_BASE + i;
  return null;
}
async function locate() {
  // both blocks sit near the start of RAM: read 1 KB first, the full 24 KB only if needed
  let ram = await rd(RAM_BASE, 1024);
  if (findMagic(ram, LOG_MAGIC) === null || findMagic(ram, MB_MAGIC) === null) ram = await rd(RAM_BASE, RAM_SIZE);
  S.logAddr = findMagic(ram, LOG_MAGIC); S.mbAddr = findMagic(ram, MB_MAGIC);
  if (S.logAddr === null) throw new Error("board answers, but no TinyFC logger in its RAM (other firmware, or still starting)");
}

async function readStatus() {
  if (S.logAddr === null) await locate();
  const n = 4 * LOG_FIELDS.length;
  for (let k = 0; k < 3; k++) {
    const a = await rd(S.logAddr, n), b = await rd(S.logAddr, n);
    if (STABLE.every(i => u32(a, 4 * i) === u32(b, 4 * i))) {
      const st = {}; LOG_FIELDS.forEach((f, i) => st[f] = i32(b, 4 * i));
      if (u32(b, 0) !== LOG_MAGIC) { S.logAddr = null; throw new Error("status block moved (board reset or reflashed)"); }
      return st;
    }
  }
  throw new Error("status block read differently 3 times running (check the wiring)");
}

// ---- the mailbox (mailbox.h): write the request (sequence number last), poll until the board answers
async function request(cmd, arg0 = 0, arg1 = 0, key = 0, want = 0, timeoutMs = 10000) {
  if (S.mbAddr === null) await locate();
  if (S.mbAddr === null) throw new Error("no mailbox in RAM");
  const hdr = async () => { const b = await rd(S.mbAddr, HDR); const h = {}; MB_FIELDS.forEach((f, i) => h[f] = u32(b, 4 * i)); return h; };
  let h = await hdr();
  if (h.magic !== MB_MAGIC) { S.mbAddr = null; throw new Error("mailbox moved (board reset?)"); }
  const seq = S.seq = ((Math.max(h.done_seq, S.seq) + 1) >>> 0) || 1;   // never reuse a sequence number
  for (const [off, v] of [[8, cmd], [12, arg0], [16, arg1], [20, key], [4, seq]]) await wr(S.mbAddr + off, v);
  const t0 = Date.now();
  for (;;) {
    h = await hdr();
    if (h.magic !== MB_MAGIC) { S.mbAddr = null; throw new Error("mailbox moved (board reset?)"); }
    if (h.done_seq === seq) return { h, win: want ? await rd(S.mbAddr + HDR, want) : null };
    if (Date.now() - t0 > timeoutMs) {
      try { await wr(S.mbAddr + 8, 0); await wr(S.mbAddr + 20, 0); } catch (_) {}   // cancel: never let it run later
      throw new Error("board did not answer request " + seq);
    }
    await sleep(2);
  }
}
// a request that's safe to repeat (INFO, BLANK), tried up to 4 times
async function req(...args) {
  let last;
  for (let i = 0; i < 4; i++) {
    try { return await request(...args); } catch (e) { last = e; await sleep(100); }
  }
  throw last;
}

// n flash bytes at addr, CRC-checked; a bad block is retried, and repeated bad blocks step the SWD clock down
async function flashRead(addr, n) {
  let last = "";
  for (let attempt = 1; attempt <= 8; attempt++) {
    try {
      const { h, win } = await request(CMD_READ, addr, n, 0, n, 10000);
      if (h.status !== 0) throw new Error("read " + addr.toString(16) + ": " + (MB_STATUS[h.status] || h.status));
      if (h.r_addr === addr && h.r_len === n && crc32(win) === h.r_crc32) { S.badBlocks = 0; return win; }
      last = "CRC/address mismatch";
    } catch (e) { last = e.message; }
    S.badBlocks++;
    if (S.badBlocks % 2 === 0) {
      const slower = SPEEDS.find(k => k < S.khz);
      if (slower) { S.khz = slower; S.link.swd = false; say("SWD clock now " + slower + " kHz", "warn"); }
    }
    S.retries++;                    // one re-read is routine; say so only when a block fails again
    if (attempt >= 2) say("block " + addr.toString(16).toUpperCase().padStart(6, "0") + ": " + last + " (try " + attempt + " of 8)", "warn");
    await sleep(50);
  }
  throw new Error("block failed 8 times (" + last + "): check the wiring");
}

async function slotUsed(k) { return !allFF(await flashRead(k * SLOT_SIZE, 4096)); }
async function blankBytes(addr, n) {
  const { h } = await req(CMD_BLANK, addr, n, 0, 0, 10000);
  if (h.status !== 0 || h.r_addr !== addr || h.r_len !== n) throw new Error("blank check: bad reply");
  return h.r_value;
}
async function readFlashInfo() {
  const { h } = await req(CMD_INFO, 0, 0, 0, 0, 5000);
  const slots = [];
  for (let k = 0; k < NUM_SLOTS; k++) slots.push(await slotUsed(k));
  S.flash = { id: h.r_value, sr: h.flash_sr12, slots };
}

// ---- actions
async function doExport() {
  const stamp = timestamp(), name = BOARDS[S.uid] || "unnamed";
  let used = 0;
  S.retries = 0;
  for (let k = 0; k < NUM_SLOTS; k++) {
    if (!(await slotUsed(k))) { say("slot " + (k + 1) + ": empty"); continue; }
    used++;
    const key = S.uid + "/" + k, base = k * SLOT_SIZE, end = base + SLOT_SIZE;
    let out = S.partial.get(key) || new Uint8Array(0);
    if (out.length) {
      if (same(await flashRead(base, WINDOW), out.subarray(0, WINDOW))) say("slot " + (k + 1) + ": resuming at " + (out.length >> 10) + " KB");
      else { out = new Uint8Array(0); say("slot " + (k + 1) + ": board changed since the last try; starting over", "warn"); }
    }
    // the recording ends at the first blank page: binary search with page blank checks
    S.progress = "slot " + (k + 1) + ": finding the end of the recording";
    let lo = 0, hi = (end - base) / 256;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (await blankBytes(base + mid * 256, 256)) lo = mid; else hi = mid;
    }
    const recEnd = base + hi * 256;
    // read to the end plus one block that must be blank; if it isn't, the search was fooled: read on
    let stop = Math.min(end, base + (Math.ceil((recEnd - base) / WINDOW) + 1) * WINDOW);
    let buf = new Uint8Array(stop - base); buf.set(out);
    let got = out.length;
    const t0 = Date.now(), start = got;
    while (base + got < stop) {
      const n = Math.min(WINDOW, stop - base - got);
      const blk = await flashRead(base + got, n);
      buf.set(blk, got); got += n;
      S.partial.set(key, buf.slice(0, got));
      const rate = (got - start) / 1024 / Math.max((Date.now() - t0) / 1000, 0.1);
      const total = stop - base, left = Math.max(total - got, 0) / 1024 / rate;
      S.progress = "slot " + (k + 1) + ": " + (got >> 10) + " of " + (total >> 10) + " KB (" + Math.floor(100 * got / total) +
        "%), " + rate.toFixed(0) + " KB/s, about " + Math.floor(left / 60) + ":" + String(Math.floor(left % 60)).padStart(2, "0") + " left";
      render();
      if (base + got >= stop && stop < end && !allFF(blk)) {
        stop = Math.min(end, stop + WINDOW);
        const bigger = new Uint8Array(stop - base); bigger.set(buf.subarray(0, got)); buf = bigger;
        say("slot " + (k + 1) + ": data past the expected end; reading on", "warn");
      }
    }
    const data = buf.subarray(0, got);
    const stem = stamp + "_" + name.replace(/[^A-Za-z0-9_-]/g, "_") + "_slot" + (k + 1);
    S.progress = "slot " + (k + 1) + ": summarising";
    const sum = TinyDecode.slotSummary(data, stamp, k + 1, BOARDS[S.uid]);
    saveFile(stem + ".bin", data, "application/octet-stream");
    saveFile(stem + "_summary.txt", sum.text.replace(/\n/g, "\r\n"), "text/plain");
    S.partial.delete(key);
    say("saved " + stem + ".bin and _summary.txt", "ok");
    showSummary(k + 1, sum);
    if (sum.ok) S.exported.add(key);
    else say("slot " + (k + 1) + ": the recording has problems (see the summary)", "warn");
  }
  if (!used) say("nothing recorded on this board");
  if (S.retries) say(S.retries + " garbled block" + (S.retries > 1 ? "s were" : " was") + " caught by the CRC and read again" +
                     (S.retries > 20 ? ": the wiring is marginal" : ""), S.retries > 20 ? "warn" : "");
  await readFlashInfo();
}

async function doErase(uidAtConfirm) {
  const st = await readStatus(), uid = await readUid();
  if (uid !== uidAtConfirm || st.state !== BENCH) { say("erase cancelled: not the same board in BENCH as when you confirmed", "bad"); return; }
  S.progress = "erasing the whole flash (up to 30 s)";
  render();
  let r;
  try { r = await request(CMD_ERASE, 0, 0, ERASE_KEY, 0, 90000); }   // never retried automatically
  catch (e) { say("erase: no clear answer (" + e.message + "). The chip may still be erasing: wait 30 s; the slots re-read when it's back", "warn"); return; }
  const ok = r.h.status === 0;
  say("erase: " + (MB_STATUS[r.h.status] || r.h.status) + ", " + r.h.busy_ms + " ms", ok ? "ok" : "bad");
  if (ok) {
    S.progress = "blank check";
    render();
    const { h } = await req(CMD_BLANK, 0, 0x3FF000, 0, 0, 60000);
    const good = h.status === 0 && h.r_addr === 0 && h.r_len === 0x3FF000 && h.r_value === 0;
    say("blank check: " + (good ? "all blank" : h.r_value + " bytes not erased"), good ? "ok" : "bad");
    if (good) say("ready to fly: unplug, then connect the battery", "ok");
    for (const key of [...S.exported]) if (key.startsWith(S.uid)) S.exported.delete(key);
  }
  await readFlashInfo();
}

// ---- connection loop: one loop does everything, so USB transfers never interleave
let jobs = [];
async function mainLoop() {
  while (S.link) {
    if (S.wantDisconnect) {           // between steps, never in the middle of a USB transfer or an action
      const link = S.link;
      await link.close();             // leaves debug mode; the board keeps running untouched
      dropDevice("disconnected: the ST-Link is free for other programs");
      return;
    }
    try {
      if (!S.link.swd || !S.uid) {
        S.volts = await S.link.targetVolts();
        await S.link.connect(S.khz);
        const uid = await readUid();
        if (uid !== S.uid) { S.flash = null; S.lastFlashState = null; S.logAddr = S.mbAddr = null; S.seq = 0; }
        S.uid = uid;
        say("connected: " + (BOARDS[uid] || "unnamed board") + " (ID " + uid + ")", "ok");
      }
      if (jobs.length) {
        const [name, fn] = jobs.shift();
        S.busy = name; S.progress = ""; render();
        try { await fn(); }
        catch (e) { say(name + " failed: " + e.message, "bad"); if (name === "export") say("press Export again: it resumes where it stopped", "warn"); }
        S.busy = null; S.progress = ""; S.lastFlashState = null;
      }
      const st = await readStatus();
      S.st = st; S.error = "";
      if (st.state !== S.lastFlashState && MAILBOX_STATES.includes(st.state)) await readFlashInfo();
      S.lastFlashState = st.state;
      render();
      await sleep(400);
    } catch (e) {
      if (!S.link) break;
      S.error = e.message; S.st = null; S.link.swd = false; S.logAddr = S.mbAddr = null;
      render();
      await sleep(1000);
    }
  }
}

async function useDevice(dev) {
  if (S.link) return;
  const link = new StLink(dev);
  try { await link.open(); }
  catch (e) {
    say("could not open the ST-Link: " + e.message + (e.name === "SecurityError" || e.name === "NetworkError" ?
      " (is Mission Control or CubeProgrammer using it?)" : ""), "bad");
    return;
  }
  S.link = link; S.khz = SPEEDS[0]; S.uid = null;
  say("ST-Link found: " + link.version);
  render();
  mainLoop();
}

function dropDevice(why) {
  if (!S.link) return;
  S.link = null; S.st = null; S.uid = null; S.flash = null; S.busy = null; S.confirm = null; jobs = [];
  S.wantDisconnect = false; S.error = "";
  say(why || "ST-Link unplugged");
  render();
}

// ---- files
function timestamp() {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return "" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "_" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}
function saveFile(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---- the page
const $ = id => document.getElementById(id);
function say(msg, cls) {
  const d = document.createElement("div"), t = new Date();
  d.textContent = t.toTimeString().slice(0, 8) + "  " + msg; if (cls) d.className = cls;
  $("log").prepend(d);
  $("logBox").hidden = false;
  while ($("log").childNodes.length > 60) $("log").lastChild.remove();
}
function row(label, value, cls) { return "<div class='row'><span>" + label + "</span><span class='" + (cls || "") + "'>" + value + "</span></div>"; }
function esc(s) { return String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]); }

function showSummary(slot, sum) {
  const d = document.createElement("div"); d.className = "card";
  d.innerHTML = "<div class='label'>Slot " + slot + (sum.bench ? " (bench recording)" : "") + "</div><pre>" + esc(sum.lines.join("\n")) + "</pre>";
  $("summaries").prepend(d);
  $("sumHead").hidden = false;
}

function render() {
  const st = S.st, linked = !!S.link;
  $("connect").hidden = linked;
  $("board").hidden = !linked;
  $("name").textContent = !S.uid ? "No board found" : (BOARDS[S.uid] || "Unnamed board");
  $("uid").textContent = S.uid ? "ID " + S.uid : linked ? S.link.version : "";
  $("err").textContent = S.error ? S.error : "";
  let h = "";
  if (st) {
    const cls = st.state === FAULT ? "bad" : st.state === BENCH ? "ok" : "";
    h += row("State", STATE_NAMES[st.state] || st.state, cls);
    if (STATE_HELP[st.state]) h += "<div class='help'>" + STATE_HELP[st.state] + "</div>";
    if (st.fault) h += row("Fault " + st.fault, FAULTS[st.fault] || "?", "bad");
    h += row("Power at start", (st.batt_mv_boot / 1000).toFixed(2) + " V " + (st.batt_mv_boot >= 4600 ? "(USB)" : "(battery)"));
    h += row("Recordings", st.recordings + " since power-up");
    h += row("Firmware", st.fw_size ? "v" + st.fw_version + "  " + hex8(st.fw_crc) : "old build", st.fw_size ? "" : "warn");
    if (S.flash) {
      const idOk = S.flash.id === 0xC84016, wpOk = (S.flash.sr & 0x427D) === 0;
      h += row("Flash", (idOk ? "GD25Q32E" : S.flash.id.toString(16)) + (wpOk ? ", writable" : ", WRITE-PROTECTED"), idOk && wpOk ? "" : "bad");
      S.flash.slots.forEach((u, k) => {
        const done = S.exported.has(S.uid + "/" + k);
        h += row("Slot " + (k + 1), u ? (done ? "recording, exported" : "recording saved") : "empty", u ? (done ? "ok" : "warn") : "muted");
      });
    }
  }
  $("status").innerHTML = h || "<div class='muted'>-</div>";
  const ready = !!(st && MAILBOX_STATES.includes(st.state) && !S.busy && !S.confirm);
  $("export").disabled = !ready;
  $("erase").disabled = !(ready && st.state === BENCH);
  $("actions").hidden = !linked;
  $("disconnect").disabled = !!(S.busy || S.wantDisconnect);
  $("disconnect").textContent = S.wantDisconnect ? "Disconnecting..." : "Disconnect";
  $("progress").textContent = S.busy ? (S.progress || S.busy + "...") : "";
  $("confirm").hidden = !S.confirm;
  if (S.confirm) $("confirmText").innerHTML = S.confirm.text;
}

$("connect").onclick = async () => {
  if (!navigator.usb) { say("this browser has no WebUSB: use Chrome", "bad"); return; }
  try {
    // an ST-Link allowed before is reused without the picker (e.g. after Disconnect)
    const known = (await navigator.usb.getDevices()).find(x => StLink.FILTERS.some(f => f.productId === x.productId));
    await useDevice(known || await navigator.usb.requestDevice({ filters: StLink.FILTERS }));
  }
  catch (e) { if (e.name !== "NotFoundError") say(e.message, "bad"); }
};
$("disconnect").onclick = () => { if (S.link) { S.wantDisconnect = true; jobs = []; S.confirm = null; render(); } };
$("export").onclick = () => { jobs.push(["export", doExport]); render(); };
$("erase").onclick = () => {
  const unsaved = (S.flash ? S.flash.slots : []).map((u, k) => u && !S.exported.has(S.uid + "/" + k) ? k + 1 : 0).filter(Boolean);
  S.confirm = { uid: S.uid, text: "Erase the <b>whole flash</b> on " + esc(BOARDS[S.uid] || "this board") + "?" +
    (unsaved.length ? " <span class='bad'>Slot " + unsaved.join(" and ") + " holds data you haven't exported!</span>" : "") +
    " Type ERASE to confirm." };
  $("confirmInput").value = "";
  render();
  $("confirmInput").focus();
};
$("confirmGo").onclick = () => {
  if (!S.confirm) return;
  if ($("confirmInput").value.trim() !== "ERASE") { say("erase not started: type ERASE exactly", "warn"); return; }
  const uid = S.confirm.uid; S.confirm = null;
  jobs.push(["erase", () => doErase(uid)]);
  render();
};
$("confirmCancel").onclick = () => { S.confirm = null; say("erase cancelled"); render(); };

if (!navigator.usb) say("This browser has no WebUSB. Use Chrome on Android or a desktop.", "bad");
else {
  navigator.usb.addEventListener("connect", e => { if (StLink.FILTERS.some(f => f.productId === e.device.productId)) useDevice(e.device); });
  navigator.usb.addEventListener("disconnect", e => { if (S.link && e.device === S.link.dev) dropDevice(); });
  // an ST-Link allowed before is opened straight away, no picker
  navigator.usb.getDevices().then(ds => { const d = ds.find(x => StLink.FILTERS.some(f => f.productId === x.productId)); if (d) useDevice(d); });
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
render();
