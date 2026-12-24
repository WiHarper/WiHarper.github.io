// ST-Link over WebUSB: just enough of the ST-Link V2/V2-1/V3 USB protocol (as the open-source stlink, OpenOCD
// and pyOCD projects use it) to connect over SWD without resetting the target, and read and write its memory.
"use strict";
(function (root) {
  const OK = 0x80;
  const PROBES = {           // product ID -> name, command endpoints, V3 or not
    0x3748: { name: "ST-Link V2",   out: 2, in: 1, v3: false },
    0x374B: { name: "ST-Link V2-1", out: 1, in: 1, v3: false },
    0x3752: { name: "ST-Link V2-1", out: 1, in: 1, v3: false },
    0x374E: { name: "ST-Link V3",   out: 1, in: 1, v3: true },
    0x374F: { name: "ST-Link V3",   out: 1, in: 1, v3: true },
    0x3753: { name: "ST-Link V3",   out: 1, in: 1, v3: true },
    0x3754: { name: "ST-Link V3",   out: 1, in: 1, v3: true },
  };
  const FILTERS = Object.keys(PROBES).map(p => ({ vendorId: 0x0483, productId: +p }));
  const hex8 = n => (n >>> 0).toString(16).toUpperCase().padStart(8, "0");
  const le32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
  const u32 = (b, i) => (b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24) >>> 0;

  class StLink {
    constructor(dev) {
      this.dev = dev;
      this.probe = PROBES[dev.productId];
      this.name = this.probe ? this.probe.name : "unknown ST-Link";
      this.swd = false;              // in an SWD session with a target
      this.chain = Promise.resolve(); // USB commands run one at a time, in order
    }

    // serialise: the status poll and an export must never interleave USB transfers
    run(fn) {
      const p = this.chain.then(fn, fn);
      this.chain = p.catch(() => {});
      return p;
    }

    async _xfer(bytes, inLen, outData) {
      const cdb = new Uint8Array(16); cdb.set(bytes);
      const w = await this.dev.transferOut(this.probe.out, cdb);
      if (w.status !== "ok") throw new Error("USB write failed (" + w.status + ")");
      if (outData) {
        const d = await this.dev.transferOut(this.probe.out, outData);
        if (d.status !== "ok") throw new Error("USB write failed (" + d.status + ")");
      }
      if (!inLen) return null;
      const r = await this.dev.transferIn(this.probe.in, inLen);
      if (r.status !== "ok") throw new Error("USB read failed (" + r.status + ")");
      return new Uint8Array(r.data.buffer.slice(r.data.byteOffset, r.data.byteOffset + r.data.byteLength));
    }

    async open() {
      if (!this.probe) throw new Error("not a supported ST-Link");
      const d = this.dev;
      if (!d.opened) await d.open();
      if (d.configuration === null) await d.selectConfiguration(1);
      // the debug interface is the vendor-specific one; the others are mass storage and the serial port
      const intf = d.configuration.interfaces.find(i => i.alternates[0].interfaceClass === 0xFF);
      if (!intf) throw new Error("no debug interface on this ST-Link");
      await d.claimInterface(intf.interfaceNumber);
      const v = await this._xfer([0xF1], 6);                          // GET_VERSION
      this.version = this.probe.v3 ? this.name : this.name + " J" + ((v[0] << 8 | v[1]) >> 6 & 0x3F);
    }

    async targetVolts() {
      const tv = await this._xfer([0xF7], 8);                         // GET_TARGET_VOLTAGE
      const a0 = u32(tv, 0), a1 = u32(tv, 4);
      return a0 ? 2 * a1 * 1.2 / a0 : 0;
    }

    // start an SWD session without resetting the target (the board keeps running)
    async connect(khz) {
      const mode = (await this._xfer([0xF5], 2))[0];                  // GET_CURRENT_MODE
      if (mode === 0x00) await this._xfer([0xF3, 0x07], 0);           // leave DFU mode
      if (mode === 0x02) await this._xfer([0xF2, 0x21], 0);           // close a debug session left open
      this.swd = false;
      if (!this.probe.v3) {
        const div = { 4000: 0, 1800: 1, 950: 3, 480: 7, 240: 15, 125: 31, 100: 40, 50: 79, 25: 158, 15: 265, 5: 798 }[khz];
        await this._xfer([0xF2, 0x43, div & 255, div >> 8], 2);       // SWD clock (ignored by old firmware)
      }
      const e = await this._xfer([0xF2, 0x30, 0xA3], 2);              // enter SWD, no reset
      if (e[0] !== OK) throw new Error("no board answering over SWD (status 0x" + e[0].toString(16) + ")");
      const ids = await this._xfer([0xF2, 0x31], 12);                 // READ_IDCODES
      if (ids[0] !== OK) throw new Error("no board answering over SWD");
      this.swd = true;
      return u32(ids, 4);
    }

    async _status(what, addr) {
      const st = await this._xfer([0xF2, 0x3B], 2);                   // GETLASTRWSTATUS
      if (st[0] !== OK) {
        this.swd = false;
        throw new Error("SWD " + what + " at " + hex8(addr) + " failed (status 0x" + st[0].toString(16) + ")");
      }
    }

    // read len bytes (len and addr multiples of 4) in pieces that never cross a 1 KB boundary
    async read(addr, len) {
      if (!this.swd) throw new Error("not connected");
      const out = new Uint8Array(len);
      let done = 0;
      while (done < len) {
        const a = addr + done, n = Math.min(len - done, 1024 - (a & 1023));
        await this._xfer([0xF2, 0x07, ...le32(a), n & 255, n >> 8], 0); // READMEM_32BIT
        const r = await this.dev.transferIn(this.probe.in, n);
        if (r.status !== "ok") throw new Error("USB read failed (" + r.status + ")");
        out.set(new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength), done);
        await this._status("read", a);
        done += n;
      }
      return out;
    }

    async write32(addr, value) {
      if (!this.swd) throw new Error("not connected");
      await this._xfer([0xF2, 0x08, ...le32(addr), 4, 0], 0, new Uint8Array(le32(value >>> 0)));  // WRITEMEM_32BIT
      await this._status("write", addr);
    }

    async close() {
      try { if (this.swd) await this._xfer([0xF2, 0x21], 0); } catch (_) {}  // leave debug mode
      this.swd = false;
      try { await this.dev.close(); } catch (_) {}
    }
  }

  root.StLink = StLink;
  root.StLink.FILTERS = FILTERS;
  root.StLink.u32 = u32;
  root.StLink.hex8 = hex8;
})(this);
