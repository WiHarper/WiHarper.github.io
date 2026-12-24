// 3D view: the rocket or the TinyFC board, turned by the live attitude (attitude.js). The world is z-up like the
// attitude; three.js is y-up, so everything sits in one group turned -90 deg about x.
// Rocket: Cosmic Cargo's dimensions (424 mm, 24.8 mm body, three trapezoid fins), drawn in rocket axes (nose +z)
// and turned into chip axes with the mounting from Axis setup.
// Board: TinyFC V2 Rev A to scale (16.8 x 12.4 x 1.6 mm, parts at their KiCad positions), enlarged 20x so it fills
// the view like the rocket does. Chip axes on the board: +x toward the J1/J3 header (measured: nose-up in the sled,
// header down, chip -x reads +1 g); z out of the IMU's package, which is on the bottom side, so z points out of
// the bottom face; y completes the right-handed set. The y and z signs follow from the IMU being on the bottom and
// haven't been checked against the datasheet's axis drawing: lay the board top-up and chip z should read -1 g.
"use strict";
(function (root) {
  const T = root.THREE;

  const COLORS = {
    dark: { bg: 0x1c1c1d, grid: 0x3a3d42, grid2: 0x2a2d31, body: 0xe8e8e8, nose: 0xd23c3c, fin: 0xd23c3c, pcb: 0x1f5e3a },
    light: { bg: 0xf1f2f3, grid: 0xc4c8cd, grid2: 0xdde0e3, body: 0xfafafa, nose: 0xd23c3c, fin: 0xd23c3c, pcb: 0x1f6b3f },
  };

  function rocket(c) {
    // Cosmic Cargo, metres
    const L = 0.424, D = 0.0248, NOSE = 0.073, ROOT = 0.070, TIP = 0.035, SPAN = 0.045, SWEEP = 0.035, FIN_T = 0.002;
    const g = new T.Group();
    const body = new T.Mesh(new T.CylinderGeometry(D / 2, D / 2, L - NOSE, 48), new T.MeshStandardMaterial({ color: c.body, roughness: 0.45 }));
    body.rotation.x = Math.PI / 2;                       // cylinder along y -> along z
    body.position.z = (L - NOSE) / 2 - L / 2;
    g.add(body);
    // ogive-ish nose from a lathe profile
    const pts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new T.Vector2((D / 2) * Math.sqrt(1 - t * t) * (1 - 0.15 * t), t * NOSE)); }
    const nose = new T.Mesh(new T.LatheGeometry(pts, 48), new T.MeshStandardMaterial({ color: c.nose, roughness: 0.4 }));
    nose.rotation.x = Math.PI / 2;
    nose.position.z = L / 2 - NOSE;
    g.add(nose);
    // three fins: trapezoids in the rocket's x-z plane, swept back, at the aft end
    const shape = new T.Shape();
    shape.moveTo(0, 0); shape.lineTo(ROOT, 0); shape.lineTo(SWEEP + TIP, SPAN); shape.lineTo(SWEEP, SPAN); shape.lineTo(0, 0);
    const finGeo = new T.ExtrudeGeometry(shape, { depth: FIN_T, bevelEnabled: false });
    finGeo.translate(0, 0, -FIN_T / 2);
    const finMat = new T.MeshStandardMaterial({ color: c.fin, roughness: 0.5 });
    for (let k = 0; k < 3; k++) {
      const holder = new T.Group();
      const fin = new T.Mesh(finGeo, finMat);
      // the shape's x runs aft from the root's leading edge, its y outward, its thickness across:
      // shape x -> rocket -z, shape y -> rocket +x, thickness -> rocket -y (a proper rotation)
      fin.matrixAutoUpdate = false;
      fin.matrix.makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(1, 0, 0), new T.Vector3(0, -1, 0));
      fin.matrix.setPosition(D / 2, 0, -L / 2 + ROOT);
      holder.add(fin);
      holder.rotation.z = k * 2 * Math.PI / 3;
      g.add(holder);
    }
    g.userData.size = L;
    return g;
  }

  // TinyFC V2 Rev A: outline and parts from tinyfc-hardware (KiCad positions, mm, board centre at the origin)
  const BOARD = { w: 16.82, h: 12.35, t: 1.6, cx: 144.29, cy: -70.495 };
  const PARTS = [  // name, x, y (KiCad position file, y already up), rotation, side, w, h, height, colour
    ["U1", 142.8, -68.745, 180, "B", 4.0, 4.0, 0.55, 0x1b1b1d],      // STM32C071, UFQFPN28
    ["U2", 144.75, -73.415, 180, "B", 2.5, 3.0, 0.86, 0x2a2a2d],     // LSM6DSV32X, LGA-14 (the IMU)
    ["U3", 145.675, -69.15, 90, "T", 2.0, 2.0, 0.8, 0xbfc3c7],       // BMP581, metal lid
    ["U4", 139.984, -73.715, 90, "B", 3.0, 2.0, 0.55, 0x1b1b1d],     // GD25Q32E, USON-8
    ["U5", 138.25, -70.015, 180, "B", 2.0, 2.0, 0.75, 0x1b1b1d],     // NCP718, WDFN-6
    ["U6", 140.855, -72.92, 0, "T", 6.0, 4.25, 4.25, 0xece4d2],      // JST GH 4-pin
    ["Q1", 137.625, -66.97, 270, "T", 1.0, 1.0, 0.4, 0x1b1b1d],
    ["D1", 146.31, -66.46, 270, "T", 1.0, 0.5, 0.4, 0xf4f4f4],
    ["D2", 144.82, -65.4, 180, "T", 1.0, 0.5, 0.4, 0xf4f4f4],
  ];

  function board(c) {
    const S = 0.001 * 20;                                // mm -> m, enlarged 20x
    const g = new T.Group();
    const pcb = new T.Mesh(new T.BoxGeometry(BOARD.w * S, BOARD.h * S, BOARD.t * S), new T.MeshStandardMaterial({ color: c.pcb, roughness: 0.6 }));
    g.add(pcb);
    for (const [, x, y, r, side, w, h, ht, col] of PARTS) {
      const turn = r % 180 !== 0;
      const m = new T.Mesh(new T.BoxGeometry((turn ? h : w) * S, (turn ? w : h) * S, ht * S), new T.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: col === 0xbfc3c7 ? 0.6 : 0 }));
      const z = (BOARD.t / 2 + ht / 2) * S * (side === "T" ? 1 : -1);
      m.position.set((x - BOARD.cx) * S, (y - BOARD.cy) * S, z);
      g.add(m);
    }
    // J1 and J3: the 2x4 header pads at the +x end (gold)
    const pad = new T.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8, roughness: 0.3 });
    for (const jx of [148.6, 151.14]) for (let k = 0; k < 4; k++) {
      const p = new T.Mesh(new T.BoxGeometry(1.2 * S, 1.6 * S, 0.05 * S), pad);
      p.position.set((jx - BOARD.cx) * S, (-70.8 + (k - 1.5) * 2.0 - BOARD.cy) * S, (BOARD.t / 2 + 0.03) * S);
      g.add(p);
    }
    // board axes (x toward the header, y across, z out of the top) -> chip axes: x same, y and z reversed
    const chip = new T.Group();
    chip.add(g);
    g.rotation.x = Math.PI;
    chip.userData.size = BOARD.w * S;
    return chip;
  }

  // the chip-from-rocket matrix for a mounting like ["+y", "-z", "-x"] (rocket x, y, z = chip ...)
  function mountMatrix(axes) {
    const col = s => { const v = [0, 0, 0]; v["xyz".indexOf(s[1])] = s[0] === "-" ? -1 : 1; return v; };
    const [a, b, c] = axes.map(col);
    return new T.Matrix4().set(a[0], b[0], c[0], 0, a[1], b[1], c[1], 0, a[2], b[2], c[2], 0, 0, 0, 0, 1);
  }

  class View {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new T.WebGLRenderer({ canvas, antialias: true });
      this.renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(35, 1, 0.01, 50);
      this.world = new T.Group();
      this.world.rotation.x = -Math.PI / 2;               // z-up world in a y-up scene
      this.scene.add(this.world);
      this.scene.add(new T.HemisphereLight(0xffffff, 0x404448, 1.6));
      const sun = new T.DirectionalLight(0xffffff, 1.8);
      sun.position.set(1.5, 3, 2);
      this.scene.add(sun);
      this.body = new T.Group();                         // turned by the attitude (chip axes -> world)
      this.world.add(this.body);
      this.target = new T.Quaternion();
      this.mode = "rocket";
      this.axes = ["+y", "-z", "-x"];
      this.controls = new T.OrbitControls(this.camera, canvas);
      this.controls.enableDamping = true;
      this.controls.enablePan = false;
      this.setTheme("dark");
      this.build();
      this.frame = this.frame.bind(this);
      requestAnimationFrame(this.frame);
    }

    setTheme(name) {
      this.colors = COLORS[name] || COLORS.dark;
      this.scene.background = new T.Color(this.colors.bg);
      if (this.grid) { this.world.remove(this.grid); this.grid.geometry.dispose(); }
      this.grid = new T.GridHelper(4, 40, this.colors.grid, this.colors.grid2);
      this.grid.rotation.x = Math.PI / 2;                // GridHelper is in x-z: lay it in the world's x-y
      this.grid.position.z = -0.3;
      this.world.add(this.grid);
      if (this.model) this.build();
    }

    setMounting(axes) { this.axes = axes; if (this.mode === "rocket") this.build(); }
    setMode(mode) { this.mode = mode; this.build(); }

    build() {
      if (this.model) this.body.remove(this.model);
      if (this.mode === "rocket") {
        const r = rocket(this.colors), mount = new T.Group();
        mount.matrixAutoUpdate = false;
        mount.matrix.copy(mountMatrix(this.axes));
        mount.add(r);
        mount.add(new T.AxesHelper(0.09));               // rocket axes: x red, y green, z (nose) blue
        this.model = mount;
        this.size = r.userData.size;
      } else {
        const b = board(this.colors);
        b.add(new T.AxesHelper(0.25));                   // chip axes
        this.model = b;
        this.size = 0.4;
      }
      this.body.add(this.model);
      const d = this.size * 2.6;
      this.camera.position.set(d * 0.75, d * 0.35, d * 0.75);
      this.controls.target.set(0, 0, 0);
      this.controls.update();
    }

    // q: chip -> world, [w, x, y, z]
    setAttitude(q) { this.target.set(q[1], q[2], q[3], q[0]); this.haveAttitude = true; }

    resize() {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (!w || !h) return;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    frame() {
      requestAnimationFrame(this.frame);
      if (this.canvas.width !== Math.round(this.canvas.clientWidth * this.renderer.getPixelRatio())) this.resize();
      // the readings arrive ~20 times a second: ease toward the latest so the motion looks continuous
      if (this.haveAttitude) this.body.quaternion.slerp(this.target, 0.35);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    }
  }
  root.TinyView = { View };
})(this);
