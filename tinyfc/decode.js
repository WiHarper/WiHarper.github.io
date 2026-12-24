// TinyFC log decoder and flight summary: a line-by-line port of decode() and flight_summary() in
// firmware/logger/tools/decode_log.py. Keep the two in step; test_decode.js checks this one against the
// _summary.txt files the Python version wrote.
"use strict";
(function (root) {
  const PAGE = 256, HDR = 16, MAGIC = 0x4654;
  const ACC_G_PER_LSB = 0.000976, GYR_DPS_PER_LSB = 0.140;

  function crc16(d, crc) {
    for (let i = 0; i < d.length; i++) {
      crc ^= d[i] << 8;
      for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc;
  }
  const hex8 = n => (n >>> 0).toString(16).toUpperCase().padStart(8, "0");
  const hex6 = n => n.toString(16).toUpperCase().padStart(6, "0");

  function parseHeader(dv, o, used) {
    const d = { fw_version: dv.getUint16(o, true) };
    if (used >= 62) d.uid = [0, 4, 8].map(k => hex8(dv.getUint32(o + 46 + k, true))).join("-");
    return d;
  }
  function parseEnd(dv, o, used) {
    if (used < 36) return {};
    const k = ["pages", "imu_samples", "baro_samples", "dropped_pages", "max_queue", "flash_errors", "imu_overruns",
               "t_end_us", "max_axis_mg"], d = {};
    k.forEach((name, i) => d[name] = dv.getUint32(o + 4 * i, true));
    return d;
  }

  // one 256-byte page at offset off -> {hdr, recs}; throws on a bad magic or an unknown record
  function parsePage(b, dv, off) {
    if (dv.getUint16(off, true) !== MAGIC) throw new Error("bad magic " + dv.getUint16(off, true).toString(16).toUpperCase().padStart(4, "0"));
    const type = b[off + 3], flight = dv.getUint16(off + 4, true), seq = dv.getUint32(off + 6, true);
    const used = dv.getUint16(off + 10, true), crc = dv.getUint16(off + 14, true);
    const crc_ok = crc16(b.subarray(off + HDR, off + PAGE), crc16(b.subarray(off, off + 14), 0xFFFF)) === crc;
    const hdr = { type, flight, seq, used, crc_ok }, recs = [];
    const p = off + HDR;
    if (crc_ok && type === 1) hdr.info = parseHeader(dv, p, used);
    if (crc_ok && type === 3) hdr.info = parseEnd(dv, p, used);
    if (type !== 2 || !crc_ok) return { hdr, recs };
    let i = 0;
    while (i < used) {
      const t = b[p + i];
      if (t === 1) {
        const n = b[p + i + 1], t_us = dv.getUint32(p + i + 2, true), s = [];
        for (let k = 0; k < n; k++) {
          const q = p + i + 6 + 12 * k, v = [];
          for (let j = 0; j < 6; j++) v.push(dv.getInt16(q + 2 * j, true));
          s.push(v);
        }
        recs.push(["imu", t_us, s]); i += 6 + 12 * n;
      } else if (t === 2) {
        const t_us = dv.getUint32(p + i + 1, true);
        const pr = b[p + i + 5] | b[p + i + 6] << 8 | b[p + i + 7] << 16;
        recs.push(["baro", t_us, pr]); i += 11;
      } else if (t === 3) {
        recs.push(["status", dv.getUint32(p + i + 1, true), dv.getUint16(p + i + 5, true)]); i += 16;
      } else if (t === 4) {
        recs.push(["event", dv.getUint32(p + i + 1, true), b[p + i + 5]]); i += 8;
      } else throw new Error("unknown record type " + t + " at payload offset " + i);
    }
    return { hdr, recs };
  }

  function decode(b) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const flights = new Map(), problems = [];
    for (let off = 0; off + PAGE <= b.length; off += PAGE) {
      let blank = true;
      for (let k = 0; k < PAGE; k++) if (b[off + k] !== 0xFF) { blank = false; break; }
      if (blank) continue;
      let r;
      try { r = parsePage(b, dv, off); }
      catch (e) { problems.push("page at 0x" + hex6(off) + ": " + e.message); continue; }
      if (!r.hdr.crc_ok) problems.push("page at 0x" + hex6(off) + " (seq " + r.hdr.seq + "): CRC failed");
      if (!flights.has(r.hdr.flight)) flights.set(r.hdr.flight, { pages: [], records: [] });
      const f = flights.get(r.hdr.flight);
      if (r.hdr.info) f[r.hdr.type === 1 ? "header" : "end"] = r.hdr.info;
      f.pages.push(r.hdr);
      for (const x of r.recs) f.records.push(x);
    }
    for (const f of flights.values()) f.records = continuousTimes(f.records);
    return { flights, problems };
  }

  // One time line in record order (see continuous_times() in decode_log.py): the 32-bit microsecond counter is
  // unwrapped once for all records together, and after a reset in flight (event 4, RESUMED: the counter restarted)
  // the times carry on from the last time before it.
  const EV_RESUMED = 4;
  function continuousTimes(recs) {
    let hi = 0, prev = null, offset = 0, last = 0;
    return recs.map(r => {
      const t = r[1];
      if (r[0] === "event" && r[2] === EV_RESUMED) { offset = last; hi = 0; prev = null; }
      if (prev !== null && t < prev && prev - t > 0x80000000) hi += 2 ** 32;
      prev = t;
      last = offset + hi + t;
      const c = r.slice(); c[1] = last; return c;
    });
  }

  function unwrap() {            // 32-bit microsecond counter -> seconds, unwrapped
    let last = null, hi = 0;
    return t => {
      if (last !== null && t < last && last - t > 0x80000000) hi += 2 ** 32;
      last = t;
      return (hi + t) / 1e6;
    };
  }

  // sample time for every IMU sample (see imu_timeline() in decode_log.py for the method)
  function imuTimeline(f) {
    const uw = unwrap(), pts = [];
    let idx = -1;
    for (const r of f.records) if (r[0] === "imu") { idx += r[2].length; pts.push([idx, uw(r[1]), r[2]]); }
    if (pts.length < 3) { const out = []; for (const p of pts) for (const s of p[2]) out.push([p[1], s]); return out; }
    const nominal = (pts[pts.length - 1][0] - pts[0][0]) / (pts[pts.length - 1][1] - pts[0][1]);
    const segs = []; let cur = [pts[0]];
    for (const p of pts.slice(1)) {
      const q = cur[cur.length - 1];
      if (Math.abs((p[1] - q[1]) - (p[0] - q[0]) / nominal) > 0.020) { segs.push(cur); cur = []; }
      cur.push(p);
    }
    segs.push(cur);
    const out = [];
    for (const seg of segs) {
      const n = seg.length; let a, b;
      if (n >= 2) {
        let mx = 0, my = 0; for (const p of seg) { mx += p[0]; my += p[1]; } mx /= n; my /= n;
        let sxx = 0, sxy = 0; for (const p of seg) { sxx += (p[0] - mx) ** 2; sxy += (p[0] - mx) * (p[1] - my); }
        b = sxx ? sxy / sxx : 1 / nominal;
        a = my - b * mx;
        let m = Infinity; for (const p of seg) m = Math.min(m, p[1] - (a + b * p[0]));
        a += m;
      } else { b = 1 / nominal; a = seg[0][1] - b * seg[0][0]; }
      let i = seg[0][0] - seg[0][2].length + 1;
      for (const p of seg) for (const s of p[2]) { out.push([a + b * i, s]); i++; }
    }
    return out;
  }

  const maxOf = (arr, lo, hi) => { let m = -Infinity; for (let i = lo; i < hi; i++) if (arr[i] > m) m = arr[i]; return m; };
  const minOf = (arr, lo, hi) => { let m = Infinity; for (let i = lo; i < hi; i++) if (arr[i] < m) m = arr[i]; return m; };

  function flightNumbers(f) {
    const uw0 = unwrap();
    let trig = null;
    for (const r of f.records) if (r[0] === "event") { const t = uw0(r[1]); if (trig === null && (r[2] === 1 || r[2] === 3)) trig = t; }
    if (trig === null) return null;
    const rows = imuTimeline(f);
    if (!rows.length) return null;
    const t = rows.map(r => r[0] - trig);
    const mag = rows.map(([, s]) => Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]) * ACC_G_PER_LSB);
    let i0 = t.findIndex(x => x >= 0); if (i0 < 0) i0 = 0;
    let k = i0;                    // end of boost: |a| stays below 3 g for 50 samples
    while (k < t.length - 1 && (mag[k + 1] >= 3.0 || (k + 50 < t.length && maxOf(mag, k + 1, k + 50) >= 3.0))) k++;
    const br = f.records.filter(r => r[0] === "baro");
    if (!br.length) return null;
    const uw = unwrap();
    const tb = br.map(r => uw(r[1]) - trig);
    const alt = br.map(r => 44330.77 * (1 - Math.pow(r[2] / 64.0 / 101325, 0.190263)));
    let pad = alt.filter((a, i) => tb[i] < -0.1); if (!pad.length) pad = alt.slice(0, 20);
    const p0 = pad.reduce((x, y) => x + y, 0) / pad.length;
    const agl = alt.map(a => a - p0);
    let ia = 0; for (let i = 1; i < agl.length; i++) if (agl[i] > agl[ia]) ia = i;
    const n = { apogee: agl[ia], t_apogee: tb[ia], boost_g: maxOf(mag, 0, k + 1), eject_g: null, t_eject: null,
                clipped: false, descent: null, t_land: null };
    let j = i0; while (j > 0 && mag[j - 1] >= 3.0) j--;
    n.burn = t[k] - t[j];
    const win = []; for (let i = k + 1; i < t.length; i++) if (t[i] < tb[ia] + 10) win.push(i);
    if (win.length) {
      let ie = win[0]; for (const i of win) if (mag[i] > mag[ie]) ie = i;
      n.eject_g = mag[ie]; n.t_eject = t[ie];
      n.clipped = win.some(i => Math.max(Math.abs(rows[i][1][0]), Math.abs(rows[i][1][1]), Math.abs(rows[i][1][2])) >= 32760);
    }
    let land = null;
    for (let i = ia; i < tb.length - 300; i++) if (maxOf(agl, i, i + 300) - minOf(agl, i, i + 300) < 1.0) { land = i; break; }
    if (land !== null && land - ia > 200) {
      n.t_land = tb[land];
      const a0 = ia + 100, a1 = land - 50;
      if (a1 > a0) n.descent = -(agl[a1] - agl[a0]) / (tb[a1] - tb[a0]);
    }
    let spin = 0; for (const [, s] of rows) spin = Math.max(spin, Math.abs(s[3]), Math.abs(s[4]), Math.abs(s[5]));
    n.spin = spin * GYR_DPS_PER_LSB;
    const st = f.records.filter(r => r[0] === "status");
    n.batt = st.length ? [Math.min(...st.map(r => r[2])) / 1000, Math.max(...st.map(r => r[2])) / 1000] : null;
    return n;
  }

  function logOk(f) {
    const seqs = f.pages.map(p => p.seq).sort((a, b) => a - b), types = f.pages.map(p => p.type), e = f.end || {};
    const problems = [];
    for (let i = 1; i < seqs.length; i++) if (seqs[i] !== seqs[i - 1] + 1) { problems.push("sequence gaps"); break; }
    if (!types.includes(1)) problems.push("no header page");
    if (!types.includes(3)) problems.push("no end page (power lost?)");
    if (e.pages !== undefined && (e.dropped_pages || e.flash_errors || e.imu_overruns))
      problems.push("dropped " + e.dropped_pages + ", flash errors " + e.flash_errors + ", overruns " + e.imu_overruns);
    return problems;
  }

  // Python's %.Nf rounds the exact binary value half-to-even; toFixed rounds the exact value too, so they agree
  const fx = (v, d) => v.toFixed(d);

  function flightSummary(f, boardName) {
    const n = flightNumbers(f), problems = logOk(f), h = f.header || {}, L = [];
    const bench = f.records.some(r => r[0] === "event" && r[2] === 3);
    const resets = f.records.filter(r => r[0] === "event" && r[2] === EV_RESUMED).map(r => r[1]);
    if (bench) {
      L.push("Bench recording (started from the PC), " + fx((f.records[f.records.length - 1][1] - f.records[0][1]) / 1e6, 0) + " s");
      if (n && n.batt) L.push("Battery     " + fx(n.batt[0], 2) + "-" + fx(n.batt[1], 2) + " V");
    } else if (n) {
      L.push("Apogee      " + fx(n.apogee, 1) + " m at T+" + fx(n.t_apogee, 1) + " s");
      let acc = fx(n.boost_g, 1) + " g during boost";
      if (n.eject_g) acc += ", " + (n.clipped ? ">" : "") + fx(n.eject_g, 0) + " g at ejection (T+" + fx(n.t_eject, 1) + " s)" +
                            (n.clipped ? ", sensor limit reached" : "");
      L.push("Max accel   " + acc);
      L.push("Burn        " + fx(n.burn, 2) + " s above 3 g");
      if (n.t_land) L.push("Descent     " + fx(n.descent || 0, 1) + " m/s, landed T+" + fx(n.t_land, 0) + " s");
      L.push("Max spin    " + fx(n.spin, 0) + " deg/s");
      if (n.batt) L.push("Battery     " + fx(n.batt[0], 2) + "-" + fx(n.batt[1], 2) + " V");
    } else L.push("No trigger in this recording.");
    if (resets.length) {
      const tr = f.records.find(r => r[0] === "event" && (r[2] === 1 || r[2] === 3));
      const t0 = tr ? tr[1] : resets[0];
      L.push("Reset       the board reset " + resets.length + " time" + (resets.length > 1 ? "s" : "") + " during the recording (at T+" +
             resets.map(t => fx((t - t0) / 1e6, 1)).join(", ") + " s) and carried on; under 1 s missing each time");
    }
    L.push("Log         " + (problems.length ? problems.join("; ") : "OK") + " (" + f.pages.length + " pages)");
    L.push("Board       " + (boardName || "unnamed") + (h.uid ? " (ID " + h.uid + ")" : "") + ", firmware v" +
           (h.fw_version !== undefined ? h.fw_version : "?"));
    return L;
  }

  // the whole _summary.txt for one slot's download (one block per flight number found in it)
  function slotSummary(bytes, stamp, slot, boardName) {
    const { flights, problems } = decode(bytes);
    const out = [], nums = [...flights.keys()].sort((a, b) => a - b);
    if (!nums.length) return { text: "TinyFC recording " + stamp + ", slot " + slot + "\n\nNo readable recording in the data.\n", ok: false, lines: [] };
    let ok = nums.length === 1 && !problems.length, lines = [];
    for (const num of nums) {
      const f = flights.get(num);
      const L = flightSummary(f, boardName);
      if (logOk(f).length) ok = false;
      lines = lines.concat(L);
      out.push("TinyFC recording " + stamp + ", slot " + slot + (nums.length > 1 ? ", flight " + num : "") + "\n\n" + L.join("\n") + "\n");
    }
    if (problems.length) out.push("\nProblems:\n" + problems.slice(0, 20).join("\n") + "\n");
    const bench = [...flights.values()].some(f => f.records.some(r => r[0] === "event" && r[2] === 3));
    return { text: out.join("\n"), ok, lines, bench, problems };
  }

  const api = { decode, flightSummary, slotSummary };
  if (typeof module !== "undefined") module.exports = api; else root.TinyDecode = api;
})(this);
