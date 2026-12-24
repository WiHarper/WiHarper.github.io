// Attitude from the logger's live readings: gyro integration, corrected toward the accelerometer's "up" while the
// board is roughly still (a Mahony complementary filter). Works in the chip's own axes; the page turns it into
// rocket axes with the mounting from Axis setup. Heading (rotation about the vertical) has nothing to correct it
// (no compass), so it slowly drifts: resetHeading() zeroes it.
// q is the rotation from chip axes to the world (x, y level, z up), as [w, x, y, z].
"use strict";
(function (root) {
  const D2R = Math.PI / 180;
  const norm3 = v => { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
                          a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const qnorm = q => { const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return q.map(x => x / n); };
  // rotate vector v by q (body -> world)
  function rot(q, v) {
    const p = qmul(qmul(q, [0, v[0], v[1], v[2]]), [q[0], -q[1], -q[2], -q[3]]);
    return [p[1], p[2], p[3]];
  }
  // the shortest rotation taking unit vector a onto unit vector b
  function between(a, b) {
    const c = cross(a, b), d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    if (d < -0.9999) { const ax = norm3(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])); return [0, ax[0], ax[1], ax[2]]; }
    return qnorm([1 + d, c[0], c[1], c[2]]);
  }

  class Attitude {
    constructor() { this.reset(); }
    reset() { this.q = [1, 0, 0, 0]; this.bias = [0, 0, 0]; this.ready = false; this.still = false; }

    // acc in mg and gyro in mdps, chip axes (the firmware's ~70 ms smoothed live values); dt in s
    update(acc, gyro, dt) {
      const g = acc.map(v => v / 1000), mag = Math.hypot(g[0], g[1], g[2]);
      const w = gyro.map(v => v / 1000);                                  // deg/s
      if (!(mag > 0.2)) return;
      const up = norm3(g);                                                // at rest the accelerometer reads "up"
      if (!this.ready) { this.q = between(up, [0, 0, 1]); this.ready = true; return; }
      dt = Math.min(Math.max(dt, 0), 0.25);
      // still: about 1 g and hardly turning. Then the gyro reading is its offset (up to 0.34 deg/s measured on
      // Orion), learned over ~4 s, and the accelerometer can be trusted for "up".
      const wmag = Math.hypot(w[0] - this.bias[0], w[1] - this.bias[1], w[2] - this.bias[2]);
      this.still = Math.abs(mag - 1) < 0.06 && wmag < 6;
      if (this.still) { const k = Math.min(1, dt / 4); for (let i = 0; i < 3; i++) this.bias[i] += (w[i] - this.bias[i]) * k; }
      const r = w.map((v, i) => (v - this.bias[i]) * D2R);                // rad/s
      // correction toward the measured up: strong when still, weaker when moving, none in free fall or a hard push
      const kp = Math.abs(mag - 1) < 0.15 ? (this.still ? 2.0 : 0.6) : 0;
      if (kp) {
        const pred = rot([this.q[0], -this.q[1], -this.q[2], -this.q[3]], [0, 0, 1]);   // world up, seen from the chip
        const e = cross(up, pred);
        for (let i = 0; i < 3; i++) r[i] += kp * e[i];
      }
      const dq = qmul(this.q, [0, r[0], r[1], r[2]]);
      this.q = qnorm(this.q.map((v, i) => v + 0.5 * dt * dq[i]));
    }

    // turn about the vertical so that `axis` (chip axes) points along world +x (or, if it's vertical, so that
    // `side` does): the view then starts from the same heading every time
    resetHeading(axis, side) {
      let v = rot(this.q, axis);
      if (Math.hypot(v[0], v[1]) < 0.3) v = rot(this.q, side);
      const yaw = Math.atan2(v[1], v[0]);
      this.q = qnorm(qmul([Math.cos(-yaw / 2), 0, 0, Math.sin(-yaw / 2)], this.q));
    }

    // tilt from vertical (deg) of `nose` (chip axes), and the roll angle about it: the direction `side` points,
    // seen from above, -180..180 deg
    angles(nose, side) {
      const n = rot(this.q, nose), s = rot(this.q, side);
      return { tilt: Math.acos(Math.max(-1, Math.min(1, n[2]))) / D2R, roll: Math.atan2(s[1], s[0]) / D2R };
    }
  }
  Attitude.rot = rot;
  const api = { Attitude };
  if (typeof module !== "undefined") module.exports = api; else root.TinyAttitude = api;
})(this);
