// TinyFC Mission Control (web): status, live readings, export, erase, bench recordings, axis setup and the board's
// name, for a TinyFC Rev A logger (firmware v3 or v4) through an ST-Link. Same protocol and checks as tinyfc.py.
"use strict";
const { u32, hex8 } = StLink;

// ---- the board (see logger.h, mailbox.h)
const RAM_BASE = 0x20000000, RAM_SIZE = 24 * 1024;
const LOG_MAGIC = 0x10C6E401, MB_MAGIC = 0x584F424D, UID_ADDR = 0x1FFF7550;
const LOG_FIELDS = ["magic", "state", "fault", "slot", "flight", "batt_mv_boot", "vdda_mv_boot", "nonblank0", "nonblank1",
  "trig_source", "pages_written", "imu_samples", "baro_samples", "dropped_pages", "max_queue", "flash_errors",
  "imu_overruns", "max_amag_mg", "recordings", "loop_max_us", "acc_x", "acc_y", "acc_z", "gyro_x", "gyro_y", "gyro_z",
  "p_raw", "t_raw", "batt_mv_now", "live_count", "fw_version", "fw_crc", "fw_size", "uid0", "uid1", "uid2",
  // v4 only (on v3 these words are whatever follows the block in RAM: use them only if fw_version >= 4)
  "num_slots", "slot_size", "false_starts", "stop_reason", "reset_flags", "spi_timeouts", "adc_timeouts",
  "name0", "name1", "name2", "name3"];
// fields that change only on events, so two quick reads must agree on them (a bad cable can flip bits unseen)
const STABLE = ["magic", "state", "fault", "slot", "flight", "batt_mv_boot", "vdda_mv_boot", "nonblank0", "nonblank1",
  "trig_source", "recordings", "fw_version", "fw_crc", "fw_size"].map(f => LOG_FIELDS.indexOf(f));
const BOOT = 0, ARMED = 1, RECORDING = 2, FINISHING = 3, FULL = 4, BENCH = 5, FAULT = 6;
const STATE_NAMES = ["BOOT", "ARMED", "RECORDING", "FINISHING", "FULL", "BENCH", "FAULT"];
const STATE_HELP = ["checking or erasing the flash", "waiting for launch", "recording",
  "writing the last pages", "recording saved: export, then erase on USB", "", "see the fault below"];
const LIVE_STATES = [ARMED, RECORDING, FINISHING, FULL, BENCH];
const STOP_REASONS = { 1: "landed", 2: "flash full", 3: "timer (bench)", 4: "flush timeout" };
const FAULTS = { 1: "IMU did not configure", 2: "barometer did not configure", 3: "flash ID or protection bits wrong",
  5: "flash write error" };
const MAILBOX_STATES = [ARMED, FULL, BENCH, FAULT];
const SLOT_SIZE = 0x1FF800, NUM_SLOTS = 2;           // firmware v3; v4 says its own layout in the status block
const v4 = () => !!(S.st && S.st.fw_version >= 4);
function layout() {                                   // [number of slots, slot size]
  const st = S.st;
  if (v4() && (st.num_slots === 1 || st.num_slots === 2) && st.slot_size > 0 && st.slot_size <= 0x400000) return [st.num_slots, st.slot_size];
  return [NUM_SLOTS, SLOT_SIZE];
}
// the name the board keeps in its own flash (v4), else the list below
function boardName() {
  if (v4()) {
    let n = "";
    for (const k of ["name0", "name1", "name2", "name3"]) for (let i = 0; i < 4; i++) {
      const c = (S.st[k] >>> (8 * i)) & 255;
      if (c >= 32 && c < 127) n += String.fromCharCode(c); else if (c) return BOARDS[S.uid] || null;
    }
    if (n) return n;
  }
  return BOARDS[S.uid] || null;
}
const WINDOW = 8192, HDR = 64;
const CMD_INFO = 1, CMD_READ = 2, CMD_BLANK = 3, CMD_ERASE = 4, CMD_TRIGGER = 5, CMD_SET_NAME = 6;
const ERASE_KEY = 0xE7A5E000, NAME_KEY = 0x4E414D45;
const MB_FIELDS = ["magic", "req_seq", "cmd", "arg0", "arg1", "key", "done_seq", "status", "r_addr", "r_len", "r_crc32",
  "r_value", "batt_mv", "flash_sr12", "busy_ms", "reserved"];
const MB_STATUS = { 0: "ok", 1: "bad command", 2: "bad arguments", 3: "refused: wrong key", 4: "refused: not on USB 5 V",
  5: "refused: flash protection bits set", 6: "flash timeout", 7: "flash command failed",
  8: "refused: board busy, or not allowed in this mode" };
// board names for firmware v3 (v4 boards carry their own), from logger/tools/boards.json
const BOARDS = {
  "007D0040-53465006-20353446": "Eagle", "002B003F-53465006-20353446": "Intrepid",
  "006C0041-53465006-20353446": "Challenger", "003B003F-53465006-20353446": "Antares",
  "00490040-53465006-20353446": "Falcon", "007E0041-53465006-20353446": "Orion",
};
const SPEEDS = [4000, 1800, 950, 480, 240, 125];  // SWD kHz; starts at 4 MHz, steps down after repeated bad blocks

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
  renaming: false,                                 // the rename form is open
  opening: false,                                  // an ST-Link is being opened (don't start a second loop)
  zeroAlt: null,                                   // live view: altitude zero (m)
  error: "",
};

// ---- low level: SWD reads/writes that reconnect once if the session dropped
async function ensureSwd() {
  if (S.link.swd) return;
  await S.link.connect(S.khz);
  // a reconnect in the middle of a job: make sure it's still the same board (a moved cable must not splice
  // another board's flash into this download)
  if (S.uid) {
    const b = await S.link.read(UID_ADDR, 12), c = await S.link.read(UID_ADDR, 12);
    const uid = same(b, c) ? [0, 4, 8].map(k => hex8(u32(b, k))).join("-") : null;
    if (uid !== S.uid) { S.link.swd = false; S.logAddr = S.mbAddr = null; throw new Error("a different board (or a garbled ID) answered after reconnecting: stopped"); }
  }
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

// one read of the status block for the live values only (the event fields keep the last checked values)
const LIVE_FIELDS = ["acc_x", "acc_y", "acc_z", "gyro_x", "gyro_y", "gyro_z", "p_raw", "t_raw", "batt_mv_now", "live_count"];
async function readLive() {
  if (S.logAddr === null || !S.st) return;
  const b = await rd(S.logAddr, 4 * LOG_FIELDS.length);
  if (u32(b, 0) !== LOG_MAGIC) return;
  for (const f of LIVE_FIELDS) S.st[f] = i32(b, 4 * LOG_FIELDS.indexOf(f));
  feedAttitude();
  renderLive();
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
  // never reuse a sequence number, nor one a request still pending on the board uses (another tool's, say)
  const seq = S.seq = ((Math.max(h.done_seq, h.req_seq, S.seq) + 1) >>> 0) || 1;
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
      // the board refused (busy recording, bad arguments): a clear answer, not a wiring problem; don't retry
      if (h.status !== 0) { const e = new Error("read " + addr.toString(16) + ": " + (MB_STATUS[h.status] || h.status)); e.final = true; throw e; }
      if (h.r_addr === addr && h.r_len === n && crc32(win) === h.r_crc32) { S.badBlocks = 0; return win; }
      last = "CRC/address mismatch";
    } catch (e) { if (e.final) throw e; last = e.message; }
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

async function slotUsed(k) { return !allFF(await flashRead(k * layout()[1], 4096)); }
async function blankBytes(addr, n) {
  const { h } = await req(CMD_BLANK, addr, n, 0, 0, 10000);
  if (h.status !== 0 || h.r_addr !== addr || h.r_len !== n) throw new Error("blank check: bad reply");
  return h.r_value;
}
async function readFlashInfo() {
  const { h } = await req(CMD_INFO, 0, 0, 0, 0, 5000);
  if (h.status !== 0) throw new Error("flash info: " + (MB_STATUS[h.status] || h.status));
  const slots = [];
  for (let k = 0; k < layout()[0]; k++) slots.push(await slotUsed(k));
  S.flash = { id: h.r_value, sr: h.flash_sr12, slots };
}

// ---- actions
async function doExport() {
  const stamp = timestamp(), name = boardName() || "unnamed";
  const [nSlots, slotSize] = layout();
  let used = 0;
  S.retries = 0;
  for (let k = 0; k < nSlots; k++) {
    if (!(await slotUsed(k))) { say("slot " + (k + 1) + ": empty"); continue; }
    used++;
    const key = S.uid + "/" + k, base = k * slotSize, end = base + slotSize;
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
    stop = Math.min(end, Math.max(stop, base + Math.ceil(out.length / WINDOW) * WINDOW));   // a resume may already be past it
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
    const sum = TinyDecode.slotSummary(data, stamp, k + 1, boardName());
    // only the .bin downloads by itself: a second automatic download makes Chrome ask "download multiple
    // files?", and if that's missed nothing is saved. The summary has its own Save button.
    saveFile(stem + ".bin", data, "application/octet-stream");
    S.partial.delete(key);
    say("download started: " + stem + ".bin (check it's in Downloads before erasing)", "ok");
    showSummary(k + 1, sum, stem + "_summary.txt");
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
  S.st = st;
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
    for (const key of [...S.partial.keys()]) if (key.startsWith(S.uid)) S.partial.delete(key);
  }
  await readFlashInfo();
}

async function doTrigger() {
  const { h } = await request(CMD_TRIGGER, 0, 0, 0, 0, 5000);
  if (h.status === 0) say("recording started (120 s; the board says busy until it's done)", "ok");
  else say("record: " + (MB_STATUS[h.status] || h.status), "bad");
}

async function doRename(uidAtConfirm, name) {
  const st = await readStatus(), uid = await readUid();
  if (uid !== uidAtConfirm || st.state !== BENCH) { say("rename cancelled: not the same board in BENCH", "bad"); return; }
  if (S.mbAddr === null) await locate();
  const b = new Uint8Array(16);
  for (let i = 0; i < name.length; i++) b[i] = name.charCodeAt(i);
  for (let i = 0; i < 16; i += 4) await wr(S.mbAddr + HDR + i, u32(b, i));          // the name goes in the window
  const back = await rd(S.mbAddr + HDR, 16);
  if (!same(back, b)) { say("rename: the name didn't write to the board's RAM cleanly (wiring?); try again", "bad"); return; }
  const { h } = await request(CMD_SET_NAME, 0, 0, NAME_KEY, 0, 5000);
  if (h.status === 0) say("named " + name, "ok");
  else say("rename: " + (h.status === 1 ? "this firmware can't store a name (v4 needed)" : MB_STATUS[h.status] || h.status), "bad");
}

// axis setup: stand the rocket (board in its sled) nose-up and still; the axis reading about +1 g or -1 g is the
// rocket's long axis. Same rule as tinyfc.py; kept in this browser (it's the sled's mounting, not the board's).
const AXES_KEY = "tinyfc-axes";
function axes() { try { return JSON.parse(localStorage.getItem(AXES_KEY)).axes; } catch (_) { return ["+y", "-z", "-x"]; } }
async function doAxes() {
  const st = await readStatus(), a = [st.acc_x, st.acc_y, st.acc_z];
  const k = [0, 1, 2].reduce((m, i) => Math.abs(a[i]) > Math.abs(a[m]) ? i : m, 0);
  const others = [0, 1, 2].filter(i => i !== k).map(i => Math.abs(a[i]));
  if (Math.abs(a[k]) < 850 || Math.abs(a[k]) > 1150 || Math.max(...others) > 350) {
    say("axis setup: not clearly one axis up (x " + a[0] + ", y " + a[1] + ", z " + a[2] + " mg); stand it straighter", "warn");
    return;
  }
  const n = "xyz", sg = a[k] > 0 ? "+" : "-";
  const ax = ["+" + n[(k + 1) % 3], sg + n[(k + 2) % 3], sg + n[k]];
  localStorage.setItem(AXES_KEY, JSON.stringify({ axes: ax, measured_mg: a, date: timestamp().slice(0, 8) }));
  say("axes saved: rocket x, y, z = chip " + ax.join(", ") + " (measured " + a.join(" ") + " mg)", "ok");
  if (view) view.setMounting(ax);
  att.resetHeading(...headingAxes());
}
// one chip-axis reading in rocket axes ("-x" -> minus the chip x value)
function rocketAxis(st, spec, kind) {
  const v = st[kind + "_" + spec[1]];
  return spec[0] === "-" ? -v : v;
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
        if (uid !== S.uid) { S.flash = null; S.lastFlashState = null; S.logAddr = S.mbAddr = null; S.seq = 0; S.zeroAlt = null; att.reset(); S.lastLive = null; }
        S.uid = uid;
        say("connected: board ID " + uid, "ok");
      }
      if (jobs.length) {
        const [name, fn] = jobs.shift();
        S.busy = name; S.progress = ""; render();
        S.queued = null;
        let lock = null;                // keep a phone's screen on during a job (a sleeping page stalls USB)
        try { lock = navigator.wakeLock ? await navigator.wakeLock.request("screen") : null; } catch (_) {}
        try { await fn(); }
        catch (e) { say(name + " failed: " + e.message, "bad"); if (name === "export") say("press Export again: it resumes where it stopped", "warn"); }
        if (lock) lock.release().catch(() => {});
        S.busy = null; S.progress = ""; S.lastFlashState = null;
      }
      const st = await readStatus();
      S.st = st; S.error = "";
      if (st.state !== S.lastFlashState && MAILBOX_STATES.includes(st.state)) await readFlashInfo();
      S.lastFlashState = st.state;
      feedAttitude();
      render();
      // between full status checks (two reads that must agree), the live values ~20 times a second for the 3D
      // view: one read each, nothing written. Stops as soon as a job or a disconnect is waiting.
      const until = Date.now() + 450;
      while (Date.now() < until && S.link && !jobs.length && !S.wantDisconnect) {
        await sleep(45);
        if (LIVE_STATES.includes(S.st.state)) await readLive();
      }
    } catch (e) {
      if (!S.link) break;
      S.error = e.message; S.st = null; S.link.swd = false; S.logAddr = S.mbAddr = null;
      render();
      await sleep(1000);
    }
  }
}

async function useDevice(dev) {
  if (S.link || S.opening) return;                 // one loop only: a second one would interleave USB transfers
  S.opening = true;
  const link = new StLink(dev);
  try { await link.open(); }
  catch (e) {
    S.opening = false;
    say("could not open the ST-Link: " + e.message + (e.name === "SecurityError" || e.name === "NetworkError" ?
      " (is Mission Control or CubeProgrammer using it?)" : ""), "bad");
    return;
  }
  S.opening = false;
  S.link = link; S.khz = SPEEDS[0]; S.uid = null;
  say("ST-Link found: " + link.version);
  render();
  mainLoop();
}

function dropDevice(why) {
  if (!S.link) return;
  S.link = null; S.st = null; S.uid = null; S.flash = null; S.busy = null; S.confirm = null; S.renaming = false; jobs = [];
  S.queued = null;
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

// ---- attitude and the 3D view
const att = new TinyAttitude.Attitude();
let view = null;
try { view = new TinyView.View(document.getElementById("c3d")); view.setMounting(axes()); }
catch (e) { console.warn("3D view unavailable:", e); }
// chip-axes vectors of the rocket's nose (rocket z) and side (rocket x), from the mounting
function chipVec(spec) { const v = [0, 0, 0]; v["xyz".indexOf(spec[1])] = spec[0] === "-" ? -1 : 1; return v; }
function headingAxes() { const a = axes(); return [chipVec(a[0]), chipVec(a[2])]; }
function feedAttitude() {
  const st = S.st;
  if (!st || !LIVE_STATES.includes(st.state) || st.live_count === S.lastLive) return;
  const now = performance.now();
  const dt = S.lastLiveT ? (now - S.lastLiveT) / 1000 : 0;
  const first = !att.ready;
  att.update([st.acc_x, st.acc_y, st.acc_z], [st.gyro_x, st.gyro_y, st.gyro_z], dt);
  if (first && att.ready) att.resetHeading(...headingAxes());
  S.lastLive = st.live_count; S.lastLiveT = now;
  if (view && att.ready) view.setAttitude(att.q);
}

// ---- the page
const $ = id => document.getElementById(id);
function say(msg, cls) {
  const d = document.createElement("div"), t = new Date();
  d.textContent = t.toTimeString().slice(0, 8) + "  " + msg; if (cls) d.className = cls;
  $("log").prepend(d);
  $("logBox").hidden = false;
  while ($("log").childNodes.length > 80) $("log").lastChild.remove();
}
function row(label, value, cls) { return "<div class='row'><span>" + label + "</span><span class='" + (cls || "") + "'>" + value + "</span></div>"; }
function esc(s) { return String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]); }

function showSummary(slot, sum, fileName) {
  const d = document.createElement("div"); d.className = "sum";
  d.innerHTML = "<div class='help'>" + esc(fileName.replace("_summary.txt", ".bin")) + (sum.bench ? ", bench recording" : "") +
    "</div><pre>" + esc(sum.lines.join("\n")) + "</pre><button>Save summary</button>";
  d.querySelector("button").onclick = () => saveFile(fileName, sum.text.replace(/\n/g, "\r\n"), "text/plain");
  $("summaries").prepend(d);
  $("sumBox").hidden = false;
}

// one readout cell: value, unit, and the marker's place on its bar (lo..hi)
function cell(id, text, unit, x, lo, hi, color) {
  $("r" + id).innerHTML = text + (unit ? "<small>" + unit + "</small>" : "");
  const m = $("b" + id);
  if (x === null || !isFinite(x)) { m.hidden = true; return; }
  m.hidden = false;
  m.style.left = Math.max(0, Math.min(100, 100 * (x - lo) / (hi - lo))) + "%";
  m.style.setProperty("--c", color);
}
const sgn = (v, d) => (v >= 0 ? "+" : "") + v.toFixed(d);

function renderLive() {
  const st = S.st, live = !!(st && LIVE_STATES.includes(st.state) && st.p_raw > 0);
  if (!live) {
    for (const id of ["Alt", "Ax", "Rot", "P", "T", "V"]) cell(id, "–", "", null);
    $("tilt").textContent = $("roll").textContent = "–";
    return;
  }
  const ax = axes(), acc = ax.map(sp => rocketAxis(st, sp, "acc"));
  const p = st.p_raw / 64, alt = 44330.77 * (1 - Math.pow(p / 101325, 0.190263));
  if (S.zeroAlt === null) S.zeroAlt = alt;
  const h = alt - S.zeroAlt, axial = acc[2] / 1000;
  const rot = Math.hypot(st.gyro_x, st.gyro_y, st.gyro_z) / 1000, temp = st.t_raw / 65536, volts = st.batt_mv_now / 1000;
  cell("Alt", sgn(h, 1), "m", h, -10, 10, "#2698ba");
  cell("Ax", sgn(axial, 2), "g", axial, -4, 4, "#e8710a");
  cell("Rot", rot.toFixed(rot < 100 ? 1 : 0), "°/s", rot, 0, 360, "#b45fd1");
  cell("P", (p / 100).toFixed(1), "hPa", p / 100, 950, 1050, "#2fa9cd");
  cell("T", temp.toFixed(1), "°C", temp, -10, 50, "#e8a33d");
  cell("V", volts.toFixed(2), "V", volts, 3.0, 5.2, volts < 3.6 ? "#ff6b78" : "#3ccf6b");
  if (att.ready) {
    const [side, nose] = headingAxes(), a = att.angles(nose, side);
    $("tilt").textContent = a.tilt.toFixed(1) + "°";
    $("roll").textContent = sgn(a.roll, 0) + "°";
  }
}

const STATE_CLASS = { [ARMED]: "wait", [RECORDING]: "rec", [FINISHING]: "rec", [BENCH]: "ok", [FAULT]: "bad" };

function render() {
  const st = S.st, linked = !!S.link;
  // overlay: name, state, ID
  $("name").textContent = !linked ? "TinyFC Mission Control" : !S.uid ? "No board found" : (boardName() || "Unnamed board");
  $("uid").textContent = S.uid ? "ID " + S.uid : linked ? S.link.version + ": no answer from a board yet" : "Connect an ST-Link with a TinyFC on it";
  $("state").hidden = !st;
  if (st) { $("state").textContent = STATE_NAMES[st.state] || st.state; $("state").className = STATE_CLASS[st.state] || ""; }
  $("err").textContent = S.error || "";

  // side: the board
  let h = "";
  if (st) {
    if (STATE_HELP[st.state]) h += "<div class='help'>" + STATE_HELP[st.state] + "</div>";
    if (st.fault) h += row("Fault " + st.fault, FAULTS[st.fault] || "?", "bad");
    h += row("Power at start", (st.batt_mv_boot / 1000).toFixed(2) + " V " + (st.batt_mv_boot >= 4600 ? "(USB)" : "(battery)"));
    h += row("Recordings", st.recordings + " since power-up");
    if (v4() && st.false_starts) h += row("False starts", st.false_starts + " erased", "warn");
    if (v4() && st.stop_reason) h += row("Last one ended", STOP_REASONS[st.stop_reason] || st.stop_reason);
    if (v4() && (st.reset_flags >>> 29) & 1) h += row("Last reset", "watchdog", "warn");
    if (v4() && (st.spi_timeouts || st.adc_timeouts)) h += row("Bus timeouts", "SPI " + st.spi_timeouts + ", ADC " + st.adc_timeouts, "warn");
    h += row("Firmware", st.fw_size ? "v" + st.fw_version + ", " + hex8(st.fw_crc) : "old build", st.fw_size ? "" : "warn");
    h += row("SWD", S.khz + " kHz" + (S.link ? ", " + esc(S.link.version) : ""));
    h += row("Mounting", "rocket x, y, z = chip " + axes().join(", "));
  } else if (linked) h = "<div class='help'>Looking for a TinyFC on the SWD wires...</div>";
  else h = "<div class='help'>No board connected. Plug the ST-Link into this computer or phone (USB OTG), wire it to the board's SWD pads, and press Connect.</div>";
  $("status").innerHTML = h;
  let f = "";
  if (st && S.flash) {
    const idOk = S.flash.id === 0xC84016, wpOk = (S.flash.sr & 0x427D) === 0;
    f += row("Chip", (idOk ? "GD25Q32E, 4 MB" : S.flash.id.toString(16)) + (wpOk ? "" : ", WRITE-PROTECTED"), idOk && wpOk ? "" : "bad");
    const one = S.flash.slots.length === 1;
    S.flash.slots.forEach((u, k) => {
      const done = S.exported.has(S.uid + "/" + k);
      f += row(one ? "Recording" : "Slot " + (k + 1), u ? (done ? "saved, exported" : "saved, not exported") : "empty", u ? (done ? "ok" : "warn") : "muted");
    });
  }
  $("flash").innerHTML = f;
  $("flashBox").hidden = !f;
  renderLive();

  // controls
  const ready = !!(st && MAILBOX_STATES.includes(st.state) && !S.busy && !S.queued && !S.confirm && !S.renaming);
  const blank = !!(S.flash && S.flash.slots.length && S.flash.slots.some(u => !u));
  $("connect").hidden = linked;
  $("export").hidden = !linked;
  $("disconnect").hidden = !linked;
  $("export").disabled = !ready;
  $("erase").disabled = !(ready && st.state === BENCH);
  $("record").disabled = !(ready && st.state === BENCH && blank);
  $("axesBtn").disabled = !(ready && [ARMED, FULL, BENCH].includes(st.state));
  $("zero").disabled = !(st && LIVE_STATES.includes(st.state));
  $("rename").disabled = !(ready && st.state === BENCH && v4());
  $("rename").title = v4() ? "Name this board (kept on the board)" : "needs firmware v4";
  $("renameForm").hidden = !S.renaming;
  $("disconnect").disabled = !!(S.busy || S.wantDisconnect);
  $("disconnect").textContent = S.wantDisconnect ? "Disconnecting..." : "Disconnect";
  $("progress").textContent = S.busy ? (S.progress || S.busy + "...") : S.queued ? S.queued + " next" : "";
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
function queue(name, fn) { if (S.queued || S.busy) return; S.queued = name; jobs.push([name, fn]); render(); }
$("export").onclick = () => queue("export", doExport);
$("record").onclick = () => queue("record", doTrigger);
$("axesBtn").onclick = () => queue("axis setup", doAxes);
$("zero").onclick = () => { S.zeroAlt = null; renderLive(); };
$("resetHeading").onclick = () => { if (att.ready) { att.resetHeading(...headingAxes()); if (view) view.setAttitude(att.q); renderLive(); } };
function setView(mode) { if (view) view.setMode(mode); $("vRocket").classList.toggle("on", mode === "rocket"); $("vBoard").classList.toggle("on", mode === "board"); }
$("vRocket").onclick = () => setView("rocket");
$("vBoard").onclick = () => setView("board");
$("theme").onclick = () => {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  localStorage.setItem("tinyfc-theme", t);
  if (view) view.setTheme(t);
};
$("rename").onclick = () => { S.renaming = true; $("renameInput").value = boardName() || ""; render(); $("renameInput").focus(); };
$("renameCancel").onclick = () => { S.renaming = false; render(); };
$("renameGo").onclick = () => {
  const n = $("renameInput").value.trim();
  if (!/^[ -~]{1,16}$/.test(n)) { say("names are 1 to 16 plain characters (letters, digits, spaces, punctuation)", "warn"); return; }
  S.renaming = false;
  const uid = S.uid;
  queue("rename", () => doRename(uid, n));
};
$("renameInput").onkeydown = e => { if (e.key === "Enter") $("renameGo").click(); if (e.key === "Escape") $("renameCancel").click(); };
$("erase").onclick = () => {
  const unsaved = (S.flash ? S.flash.slots : []).map((u, k) => u && !S.exported.has(S.uid + "/" + k) ? k + 1 : 0).filter(Boolean);
  S.confirm = { uid: S.uid, text: "Everything on " + esc(boardName() || "this board") + "'s flash will be gone. " +
    (unsaved.length ? "<span class='bad'>" + (S.flash.slots.length === 1 ? "The recording" : "Slot " + unsaved.join(" and ")) +
      " hasn't been exported.</span>" : "Check the exported .bin is in your Downloads first.") + " Type ERASE to go ahead." };
  $("confirmInput").value = "";
  render();
  $("confirmInput").focus();
};
$("confirmGo").onclick = () => {
  if (!S.confirm) return;
  if ($("confirmInput").value.trim() !== "ERASE") { say("erase not started: type ERASE exactly", "warn"); return; }
  const uid = S.confirm.uid; S.confirm = null;
  queue("erase", () => doErase(uid));
};
$("confirmCancel").onclick = () => { S.confirm = null; say("erase cancelled"); render(); };
$("confirmInput").onkeydown = e => { if (e.key === "Enter") $("confirmGo").click(); if (e.key === "Escape") $("confirmCancel").click(); };
if (view) view.setTheme(document.documentElement.dataset.theme);

if (!navigator.usb) say("This browser has no WebUSB. Use Chrome on Android or a desktop.", "bad");
else {
  navigator.usb.addEventListener("connect", e => { if (StLink.FILTERS.some(f => f.productId === e.device.productId)) useDevice(e.device); });
  navigator.usb.addEventListener("disconnect", e => { if (S.link && e.device === S.link.dev) dropDevice(); });
  // an ST-Link allowed before is opened straight away, no picker
  navigator.usb.getDevices().then(ds => { const d = ds.find(x => StLink.FILTERS.some(f => f.productId === x.productId)); if (d) useDevice(d); });
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
render();
