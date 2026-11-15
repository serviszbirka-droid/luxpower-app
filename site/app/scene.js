// ============================================================ 3D-сцена
// Общая 3D-сцена дома для экрана на Android и для виджета на ПК.
// opts: still, pixelRatio, offsetX/offsetY (сдвиг сцены в долях экрана), offsetOff (доп. сдвиг при отключении),
//       target (точка, на которую смотрит камера), azimuth и sway (угол обзора и размах покачивания),
//       radius (расстояние камеры), zoomOff (на сколько камера подъезжает при отключении), interactive (поворот пальцем).
window.startScene = function (opts) {
  const $ = (s) => document.querySelector(s), params = new URLSearchParams(location.search), still = !!opts.still;
  const host = opts.container || null;                              // блок страницы, в котором живёт сцена; без него — весь экран
  const W = () => (host ? host.clientWidth : innerWidth), H = () => (host ? host.clientHeight : innerHeight);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $("#gl"), antialias: true, powerPreference: "high-performance" });
  } catch (e) { document.body.classList.add("nogl"); return; }
  const T = THREE;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, opts.pixelRatio || 1.25));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;   // всё неподвижно — тени считаем один раз
  renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.fog = new T.Fog(0x0a0f22, 38, 95);
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 300);
  const target = new T.Vector3(...(opts.target || [-1.2, 2.3, 0]));   // на что смотрит камера

  // ---------- текстуры рисуются на лету, без внешних файлов
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  function tex(size, draw, rx = 1, ry = 1) {
    const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d"), size);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function speckle(g, s, n, colors, min, max, a = 0.22) {
    for (let i = 0; i < n; i++) { g.fillStyle = pick(colors); g.globalAlpha = rnd(0.04, a); const r = rnd(min, max); g.fillRect(rnd(0, s), rnd(0, s), r, r); }
    g.globalAlpha = 1;
  }
  function blocks(g, s, cols, rows, colors, gap, mortar) {
    g.fillStyle = mortar; g.fillRect(0, 0, s, s);
    const w = s / cols, h = s / rows;
    for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) { g.fillStyle = pick(colors); g.fillRect(c * w + (r % 2) * w / 2 + gap, r * h + gap, w - gap * 2, h - gap * 2); }
  }
  const plasterT = tex(256, (g, s) => { g.fillStyle = "#e8e0cf"; g.fillRect(0, 0, s, s); speckle(g, s, 3200, ["#ffffff", "#cdc3ad", "#b8ac95"], 1, 3); }, 3, 2);
  const stoneT = tex(256, (g, s) => { blocks(g, s, 4, 4, ["#8a847a", "#7b756c", "#958e83", "#6d675f"], 3, "#4d4943"); speckle(g, s, 1200, ["#000", "#fff"], 1, 3, 0.12); }, 6, 1);
  const tileT = tex(256, (g, s) => {
    blocks(g, s, 8, 8, ["#56647a", "#4b586c", "#5f6e86", "#445064"], 1, "#2a323e");
    g.fillStyle = "rgba(0,0,0,.3)"; for (let r = 0; r < 8; r++) g.fillRect(0, (r + 1) * s / 8 - 5, s, 4);
  }, 5, 4);
  const brickT = tex(128, (g, s) => { blocks(g, s, 4, 8, ["#9a5a44", "#8b4f3b", "#a66450", "#7f4735"], 1, "#c9bfae"); speckle(g, s, 400, ["#000"], 1, 2, 0.15); }, 1, 2);
  const woodT = tex(128, (g, s) => {
    g.fillStyle = "#77502f"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) { g.strokeStyle = Math.random() < 0.5 ? "rgba(0,0,0,.2)" : "rgba(255,220,180,.13)"; g.beginPath(); const x = rnd(0, s); g.moveTo(x, 0); g.bezierCurveTo(x + rnd(-6, 6), s * 0.3, x + rnd(-6, 6), s * 0.6, x + rnd(-4, 4), s); g.stroke(); }
  });
  const grassT = tex(256, (g, s) => { g.fillStyle = "#2c6a38"; g.fillRect(0, 0, s, s); speckle(g, s, 7000, ["#3f8a4a", "#245a30", "#4b9a55", "#1d4a28", "#5a9a4a"], 1, 4, 0.3); }, 9, 9);
  const soilT = tex(128, (g, s) => { g.fillStyle = "#33271f"; g.fillRect(0, 0, s, s); speckle(g, s, 1500, ["#4a3a2e", "#221a14", "#5c4a3a"], 1, 5, 0.4); }, 10, 2);
  const paveT = tex(128, (g, s) => { blocks(g, s, 2, 4, ["#b5ad9d", "#a79f90", "#c2baaa", "#9c9486"], 2, "#6f695e"); speckle(g, s, 500, ["#000", "#fff"], 1, 2, 0.1); }, 1, 5);
  // окно изнутри: тёплый свет, шторы по бокам, силуэт подоконника
  const windowT = tex(128, (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, "#ffd58a"); gr.addColorStop(1, "#ff9d3c"); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(150,70,20,.55)"; g.beginPath(); g.moveTo(0, 0); g.lineTo(34, 0); g.quadraticCurveTo(20, s * 0.55, 6, s); g.lineTo(0, s); g.fill();
    g.beginPath(); g.moveTo(s, 0); g.lineTo(s - 34, 0); g.quadraticCurveTo(s - 20, s * 0.55, s - 6, s); g.lineTo(s, s); g.fill();
    g.fillStyle = "rgba(90,40,10,.5)"; g.fillRect(44, s - 30, 12, 30); g.beginPath(); g.arc(50, s - 36, 12, 0, 7); g.fill();     // цветок на подоконнике
  });

  const std = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: 0.88, metalness: 0.02 }, o));
  const M = {
    plaster: std({ map: plasterT, bumpMap: plasterT, bumpScale: 0.01 }), stone: std({ map: stoneT, bumpMap: stoneT, bumpScale: 0.04, roughness: 0.95 }),
    tile: std({ map: tileT, bumpMap: tileT, bumpScale: 0.06, roughness: 0.7 }), brick: std({ map: brickT, bumpMap: brickT, bumpScale: 0.03 }),
    wood: std({ map: woodT, roughness: 0.75 }), darkWood: std({ map: woodT, color: 0x8a8a8a, roughness: 0.8 }), trim: std({ color: 0xf6f3ea, roughness: 0.6 }),
    shutter: std({ color: 0x2f4b46, roughness: 0.7 }), metal: std({ color: 0x3a4048, roughness: 0.45, metalness: 0.6 }), gutter: std({ color: 0xd9d9d6, roughness: 0.4, metalness: 0.5 }),
    grass: std({ map: grassT, roughness: 1 }), soil: std({ map: soilT, roughness: 1 }), pave: std({ map: paveT, bumpMap: paveT, bumpScale: 0.03, roughness: 0.95 }),
    bark: std({ color: 0x4b3a2c, roughness: 1 }), rock: std({ color: 0x7d7b78, roughness: 1, flatShading: true }),
  };
  const put = (m, x, y, z, cast = true, parent = scene) => { m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d, material, x, y, z, cast, parent) => put(new T.Mesh(new T.BoxGeometry(w, h, d), material), x, y, z, cast, parent);
  const cyl = (r1, r2, h, material, x, y, z, seg = 12, cast = true) => put(new T.Mesh(new T.CylinderGeometry(r1, r2, h, seg), material), x, y, z, cast);

  // ---------- остров
  cyl(12.4, 10.2, 3.0, M.soil, 0, -1.62, 0, 72, false);
  cyl(12.4, 12.4, 0.26, M.grass, 0, -0.11, 0, 72, false);
  for (let i = 0; i < 9; i++) { const a = rnd(0, 6.28), r = rnd(10.6, 11.9); const m = put(new T.Mesh(new T.DodecahedronGeometry(rnd(0.18, 0.42), 0), M.rock), Math.sin(a) * r, 0.12, Math.cos(a) * r); m.rotation.set(rnd(0, 3), rnd(0, 3), 0); }

  // ---------- дом
  const HX = 2.2, BASE = 0.5, WALL_H = 3.3, HALF_W = 3.7, HALF_D = 2.7, TOP = BASE + WALL_H;
  box(HALF_W * 2 + 0.3, BASE, HALF_D * 2 + 0.3, M.stone, HX, BASE / 2, 0);                                  // цоколь
  box(HALF_W * 2, WALL_H, HALF_D * 2, M.plaster, HX, BASE + WALL_H / 2, 0);                                 // стены
  box(HALF_W * 2 + 0.06, 0.9, HALF_D * 2 + 0.06, M.stone, HX, BASE + 0.45, 0, false);                       // каменная отделка низа
  const RISE = 2.6, TH = Math.atan2(RISE, HALF_W), SLOPE = Math.hypot(HALF_W, RISE) + 0.65, ROOF_D = HALF_D * 2 + 1.1, RIDGE = TOP + RISE;
  const gable = new T.Shape(); gable.moveTo(-HALF_W, 0); gable.lineTo(HALF_W, 0); gable.lineTo(0, RISE); gable.lineTo(-HALF_W, 0);
  put(new T.Mesh(new T.ExtrudeGeometry(gable, { depth: HALF_D * 2, bevelEnabled: false }), M.plaster), HX, TOP, -HALF_D);  // фронтоны
  for (const side of [-1, 1]) {                                                                             // скаты крыши со свесами
    const slab = box(SLOPE, 0.16, ROOF_D, M.tile, HX + side * (SLOPE / 2) * Math.cos(TH), RIDGE - (SLOPE / 2) * Math.sin(TH) + 0.1, 0);
    slab.rotation.z = -side * TH;
    const fascia = box(0.1, 0.22, ROOF_D, M.trim, HX + side * SLOPE * Math.cos(TH), RIDGE - SLOPE * Math.sin(TH) + 0.06, 0); fascia.rotation.z = -side * TH;
    const gut = cyl(0.07, 0.07, ROOF_D, M.gutter, HX + side * (SLOPE * Math.cos(TH) + 0.08), RIDGE - SLOPE * Math.sin(TH) - 0.02, 0, 10); gut.rotation.x = Math.PI / 2;
    cyl(0.05, 0.05, TOP - 0.1, M.gutter, HX + side * (HALF_W + 0.1), TOP / 2 + 0.05, HALF_D - 0.15, 8);       // водосточная труба
  }
  const ridge = cyl(0.11, 0.11, ROOF_D, M.metal, HX, RIDGE + 0.2, 0, 10); ridge.rotation.x = Math.PI / 2;
  // солнечные панели на обоих скатах: два ряда по три; показываются, только если у владельца есть панели
  const pvPanels = [], pvGlass = std({ color: 0x14244c, roughness: 0.25, metalness: 0.55 }), pvFrame = std({ color: 0xc9ced6, roughness: 0.5, metalness: 0.6 });
  for (const side of [-1, 1]) for (let row = 0; row < 2; row++) for (let col = -1; col <= 1; col++) {
    const s = 1.15 + row * 1.5, px = HX + side * s * Math.cos(TH), py = RIDGE - s * Math.sin(TH) + 0.24, pz = col * 1.75;
    const frame = box(1.36, 0.06, 1.62, pvFrame, px, py, pz, false), glass = box(1.26, 0.07, 1.52, pvGlass, px, py + 0.012, pz, false);
    frame.rotation.z = glass.rotation.z = -side * TH; frame.visible = glass.visible = false; pvPanels.push(frame, glass);
  }
  box(0.8, 2.3, 0.8, M.brick, HX + 1.9, RIDGE - 0.6, -1.1); box(1.0, 0.14, 1.0, M.stone, HX + 1.9, RIDGE + 0.6, -1.1);   // труба
  box(0.5, 0.2, 0.5, M.metal, HX + 1.9, RIDGE + 0.75, -1.1);

  // окна: рама, переплёт, подоконник, ставни, свет со шторами
  const glass = new T.MeshStandardMaterial({ color: 0x0b0c10, emissive: 0xffffff, emissiveMap: windowT, emissiveIntensity: 1, roughness: 0.25 });
  function windowAt(x, y, z, ry, w = 1.25, h = 1.5, shutters = true) {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    const b = (bw, bh, bd, m, px = 0, py = 0, pz = 0) => box(bw, bh, bd, m, px, py, pz, true, g);
    b(w + 0.22, h + 0.22, 0.1, M.trim); b(w, h, 0.12, glass);
    b(0.06, h, 0.15, M.trim); b(w, 0.06, 0.15, M.trim, 0, h * 0.18);
    b(w + 0.45, 0.09, 0.3, M.trim, 0, -h / 2 - 0.14, 0.08);                                                   // подоконник
    b(w + 0.3, 0.12, 0.16, M.trim, 0, h / 2 + 0.16, 0.03);                                                    // карниз
    if (shutters) for (const sd of [-1, 1]) { b(0.42, h + 0.1, 0.07, M.shutter, sd * (w / 2 + 0.35), 0, 0.02); for (let i = -2; i <= 2; i++) b(0.36, 0.03, 0.09, M.trim, sd * (w / 2 + 0.35), i * 0.26, 0.02); }
  }
  windowAt(HX - 2.3, BASE + 1.85, HALF_D + 0.02, 0); windowAt(HX + 2.3, BASE + 1.85, HALF_D + 0.02, 0);
  windowAt(HX + HALF_W + 0.02, BASE + 1.85, 1.25, Math.PI / 2); windowAt(HX + HALF_W + 0.02, BASE + 1.85, -1.25, Math.PI / 2);
  windowAt(HX - 2.0, BASE + 1.85, -HALF_D - 0.02, Math.PI, 1.25, 1.5, false); windowAt(HX + 2.0, BASE + 1.85, -HALF_D - 0.02, Math.PI, 1.25, 1.5, false);
  const attic = put(new T.Mesh(new T.CircleGeometry(0.48, 28), glass), HX, TOP + 1.05, HALF_D + 0.03, false);
  put(new T.Mesh(new T.TorusGeometry(0.5, 0.07, 8, 32), M.trim), HX, TOP + 1.05, HALF_D + 0.04, false);
  box(0.06, 1.0, 0.05, M.trim, HX, TOP + 1.05, HALF_D + 0.05, false); box(1.0, 0.06, 0.05, M.trim, HX, TOP + 1.05, HALF_D + 0.05, false);

  // крыльцо: площадка, ступени, столбы, навес, дверь с филёнками, фонарь
  const FZ = HALF_D;
  box(3.0, BASE, 1.7, M.stone, HX, BASE / 2, FZ + 0.85); box(2.4, BASE * 0.6, 0.55, M.stone, HX, BASE * 0.3, FZ + 1.95); box(2.0, BASE * 0.3, 0.5, M.stone, HX, BASE * 0.15, FZ + 2.4);
  for (const sd of [-1, 1]) { box(0.16, 2.55, 0.16, M.trim, HX + sd * 1.3, BASE + 1.27, FZ + 1.5); box(0.26, 0.12, 0.26, M.trim, HX + sd * 1.3, BASE + 0.06, FZ + 1.5); }
  const porchRoof = box(3.4, 0.14, 2.2, M.tile, HX, BASE + 2.72, FZ + 1.0); porchRoof.rotation.x = 0.2;
  box(3.2, 0.16, 0.12, M.trim, HX, BASE + 2.5, FZ + 1.55);
  box(1.3, 2.3, 0.1, M.trim, HX, BASE + 1.15, FZ + 0.02); box(1.06, 2.1, 0.12, M.wood, HX, BASE + 1.07, FZ + 0.04);
  for (const py of [0.55, 1.45]) box(0.72, 0.62, 0.14, M.darkWood, HX, BASE + py, FZ + 0.05, false);
  put(new T.Mesh(new T.SphereGeometry(0.055, 10, 10), std({ color: 0xe9c46a, metalness: 0.9, roughness: 0.25 })), HX + 0.38, BASE + 1.05, FZ + 0.13, false);
  const lampMat = new T.MeshStandardMaterial({ color: 0x333333, emissive: 0xffd9a0, emissiveIntensity: 2 });
  box(0.14, 0.1, 0.16, M.metal, HX + 0.95, BASE + 2.2, FZ + 0.1, false);
  put(new T.Mesh(new T.SphereGeometry(0.13, 12, 12), lampMat), HX + 0.95, BASE + 2.05, FZ + 0.18, false);
  const homeLight = new T.PointLight(0xffb866, 1.4, 16, 2); homeLight.position.set(HX, 2.2, FZ + 1.6); scene.add(homeLight);
  const sideLight = new T.PointLight(0xffb866, 0.9, 12, 2); sideLight.position.set(HX + HALF_W + 1.3, 2.2, 0); scene.add(sideLight);

  // клумбы под окнами, скамейка, почтовый ящик
  const petals = [0xe85d75, 0xf2c14e, 0xffffff, 0xc77dff].map((c) => std({ color: c, roughness: 0.6 }));
  for (const sd of [-1, 1]) {
    box(1.9, 0.3, 0.5, M.darkWood, HX + sd * 2.3, 0.2, FZ + 0.45);
    for (let i = 0; i < 9; i++) put(new T.Mesh(new T.SphereGeometry(rnd(0.07, 0.12), 8, 8), pick(petals)), HX + sd * 2.3 + rnd(-0.8, 0.8), 0.42 + rnd(0, 0.12), FZ + 0.45 + rnd(-0.15, 0.15), false);
    for (let i = 0; i < 5; i++) put(new T.Mesh(new T.SphereGeometry(rnd(0.12, 0.18), 8, 8), std({ color: 0x2f7a3f, roughness: 1 })), HX + sd * 2.3 + rnd(-0.8, 0.8), 0.36, FZ + 0.45 + rnd(-0.12, 0.12), false);
  }
  box(1.6, 0.08, 0.5, M.wood, HX + 5.3, 0.55, 3.6).rotation.y = -0.5; box(1.6, 0.5, 0.07, M.wood, HX + 5.42, 0.85, 3.4).rotation.y = -0.5;
  box(0.08, 0.5, 0.4, M.metal, HX + 4.7, 0.28, 3.95).rotation.y = -0.5; box(0.08, 0.5, 0.4, M.metal, HX + 5.95, 0.28, 3.27).rotation.y = -0.5;
  cyl(0.05, 0.05, 1.1, M.bark, HX - 1.3, 0.55, 9.2, 8); box(0.3, 0.26, 0.45, std({ color: 0xb8392e, roughness: 0.5 }), HX - 1.3, 1.2, 9.2);
  box(1.6, 0.06, 6.4, M.pave, HX, 0.05, FZ + 5.8, false);                                                     // дорожка

  // ---------- энергостойка перед домом: инвертор и батарея лицом к зрителю, от неё свет идёт в дом
  const WX = HX - HALF_W, K = 1.4, SX = WX - 3.0, SZ = 3.9;
  const sb = (w, h, d, m, dx, y, dz, cast) => box(w * K, h * K, d * K, m, SX + dx * K, y * K, SZ + dz * K, cast);
  box(3.4 * K, 0.14, 1.9 * K, M.stone, SX, 0.08, SZ + 0.1, false);                                          // бетонная площадка
  sb(3.0, 2.9, 0.12, M.plaster, 0, 1.55, -0.45);                                                            // щит-стенка
  for (const sd of [-1, 1]) sb(0.13, 3.0, 0.13, M.trim, sd * 1.5, 1.55, -0.45);
  const shed = sb(3.5, 0.09, 1.5, M.tile, 0, 3.12, 0.05); shed.rotation.x = 0.22;                             // козырёк от дождя
  // инвертор: белый корпус, тёмный экран со светящимися строками, индикатор режима
  const IX = SX - 0.74 * K, IZ = SZ - 0.2 * K, ITOP = 2.48 * K;
  sb(1.05, 1.45, 0.32, std({ color: 0xf5f6f8, roughness: 0.32 }), -0.74, 1.75, -0.2);
  sb(0.66, 0.46, 0.03, std({ color: 0x0b0e14, roughness: 0.12, metalness: 0.5 }), -0.74, 2.05, -0.03, false);
  sb(1.05, 0.1, 0.34, M.metal, -0.74, 1.0, -0.2, false);
  for (let i = 0; i < 4; i++) sb(0.72, 0.025, 0.03, M.metal, -0.74, 1.28 + i * 0.09, -0.03, false);          // решётка вентиляции
  const ledMat = new T.MeshStandardMaterial({ color: 0x111111, emissive: 0x4b97f0, emissiveIntensity: 3 });
  put(new T.Mesh(new T.SphereGeometry(0.08 * K, 12, 12), ledMat), IX + 0.37 * K, 2.32 * K, IZ + 0.18 * K, false);
  const screenMat = new T.MeshStandardMaterial({ color: 0x05070a, emissive: 0x4b97f0, emissiveIntensity: 1.1 });
  sb(0.52, 0.09, 0.035, screenMat, -0.74, 2.12, -0.025, false); sb(0.36, 0.06, 0.035, screenMat, -0.82, 1.97, -0.025, false);
  const ledLight = new T.PointLight(0x4b97f0, 1.2, 7, 2); ledLight.position.set(IX, 1.9 * K, IZ + 1.4); scene.add(ledLight);
  // батарея: высокий тёмный шкаф, пять светящихся ячеек показывают заряд
  const BX = SX + 0.74 * K, BZ = SZ - 0.1 * K;
  sb(1.15, 2.0, 0.6, std({ color: 0x262b33, roughness: 0.42, metalness: 0.4 }), 0.74, 1.14, -0.1);
  sb(1.19, 0.08, 0.64, M.metal, 0.74, 2.17, -0.1, false); sb(1.19, 0.1, 0.64, M.metal, 0.74, 0.18, -0.1, false);
  const cells = [];
  for (let i = 0; i < 5; i++) { const m = new T.MeshStandardMaterial({ color: 0x0c0e12, emissive: 0x25c28a, emissiveIntensity: 2 }); cells.push(m); sb(0.84, 0.25, 0.04, m, 0.74, 0.48 + i * 0.33, 0.21, false); }
  const batLight = new T.PointLight(0x25c28a, 0.9, 7, 2); batLight.position.set(BX, 1.2 * K, BZ + 1.5); scene.add(batLight);

  // ---------- опора ЛЭП и провода
  const PX = -8.6, PZ = 2.4;
  cyl(0.11, 0.16, 7.8, M.bark, PX, 3.9, PZ, 10); box(0.14, 0.14, 2.3, M.bark, PX, 7.2, PZ); box(0.14, 0.14, 1.5, M.bark, PX, 6.6, PZ);
  box(0.08, 0.9, 0.08, M.bark, PX, 6.85, PZ + 0.5).rotation.x = 0.8; box(0.08, 0.9, 0.08, M.bark, PX, 6.85, PZ - 0.5).rotation.x = -0.8;
  for (const dz of [-1.0, 1.0]) cyl(0.06, 0.09, 0.24, std({ color: 0x9fb6c9, roughness: 0.25 }), PX, 7.4, PZ + dz, 8, false);
  box(0.3, 0.45, 0.25, M.metal, PX + 0.2, 5.6, PZ, false);                                                    // щиток на опоре
  const wireMat = new T.MeshStandardMaterial({ color: 0x14161b, roughness: 0.6, emissive: 0x000000 });
  const wire = (pts, r = 0.028) => { const c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))); scene.add(new T.Mesh(new T.TubeGeometry(c, 44, r, 6), wireMat)); return c; };
  for (const dz of [-1.0, 1.0]) wire([[PX, 7.5, PZ + dz], [PX - 5, 6.4, PZ + dz + 3], [PX - 12, 7.4, PZ + dz + 7]]);
  const gridCurve = wire([[PX, 7.5, PZ - 1.0], [PX + 1.4, 6.0, PZ - 0.2], [IX - 0.4, ITOP + 1.1, IZ + 0.05], [IX - 0.2, ITOP, IZ + 0.05]], 0.035);
  const homeMat = new T.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.5, emissive: 0xf0763c, emissiveIntensity: 0 });
  const homeCurve = new T.CatmullRomCurve3([[IX + 0.25, 1.05 * K, IZ + 0.15], [IX + 0.4, 0.3, IZ + 0.8], [WX - 1.4, 0.26, FZ + 0.9], [WX - 0.3, 0.26, FZ + 0.3], [WX + 0.12, 0.7, FZ + 0.1], [WX + 0.14, 2.6, FZ + 0.09], [WX + 0.5, 3.36, FZ + 0.09], [HX - 1.7, 3.42, FZ + 0.09], [HX + 0.95, 3.25, FZ + 0.1], [HX + 0.95, BASE + 2.2, FZ + 0.16]].map((q) => new T.Vector3(...q)), false, "catmullrom", 0.2);
  scene.add(new T.Mesh(new T.TubeGeometry(homeCurve, 90, 0.045, 6), homeMat));                              // кабель в дом светится, когда идёт энергия
  const batCurve = wire([[BX - 0.3 * K, 2.2 * K, BZ], [BX - 0.55 * K, 2.7 * K, BZ], [IX + 0.4 * K, 2.78 * K, IZ], [IX + 0.22 * K, ITOP, IZ]], 0.04);   // от батареи к инвертору

  // ---------- уличный фонарь: горит только при сети
  cyl(0.06, 0.1, 4.4, M.metal, 5.9, 2.2, 8.0, 8); const arm = box(1.0, 0.07, 0.07, M.metal, 5.45, 4.4, 8.0); arm.rotation.z = 0.12; box(0.4, 0.1, 0.22, M.metal, 5.0, 4.33, 8.0, false);
  const streetMat = new T.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff0c8, emissiveIntensity: 3 });
  box(0.32, 0.05, 0.16, streetMat, 5.0, 4.26, 8.0, false);
  const streetLight = new T.PointLight(0xfff0c8, 1.6, 15, 2); streetLight.position.set(5.0, 4.0, 8.0); scene.add(streetLight);

  // ---------- деревья: ели и лиственные, живая изгородь, забор
  const greens = [0x23512f, 0x2a6038, 0x1d4628, 0x33703f].map((c) => std({ color: c, roughness: 1 }));
  const leafy = [0x3d7d3a, 0x4a8e44, 0x2f6a31, 0x5a9a4c].map((c) => std({ color: c, roughness: 1 }));
  function spruce(x, z, s) {
    cyl(0.12 * s, 0.2 * s, 1.3 * s, M.bark, x, 0.65 * s, z, 8);
    for (let i = 0; i < 5; i++) { const m = put(new T.Mesh(new T.ConeGeometry((1.45 - i * 0.24) * s, 1.5 * s, 10), pick(greens)), x, (1.45 + i * 0.78) * s, z); m.rotation.y = rnd(0, 3); }
  }
  function blob(r) {   // крона: шар с неровной поверхностью
    const g = new T.IcosahedronGeometry(r, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + (Math.sin(p.getX(i) * 7.3) + Math.cos(p.getY(i) * 6.1) + Math.sin(p.getZ(i) * 8.7)) * 0.045; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    g.computeVertexNormals(); return g;
  }
  function oak(x, z, s) {
    cyl(0.16 * s, 0.26 * s, 2.4 * s, M.bark, x, 1.2 * s, z, 8);
    const br = cyl(0.07 * s, 0.11 * s, 1.2 * s, M.bark, x + 0.35 * s, 2.3 * s, z, 6); br.rotation.z = -0.7;
    [[0, 3.4, 0, 1.25], [0.9, 3.0, 0.3, 0.95], [-0.8, 3.1, -0.4, 1.0], [0.2, 4.2, -0.3, 0.9], [-0.2, 3.0, 0.8, 0.85]].forEach(([dx, y, dz, r]) => put(new T.Mesh(blob(r * s), pick(leafy)), x + dx * s, y * s, z + dz * s));
  }
  spruce(8.6, -3.4, 1.2); spruce(-3.8, -7.0, 1.45); spruce(-6.6, -4.6, 1.0); spruce(-9.6, -1.4, 0.85); spruce(0.7, -8.9, 1.05);
  oak(8.4, 3.4, 1.0); oak(-9.4, 4.9, 0.8);
  [[6.3, 4.4, 0.55], [7.3, 5.0, 0.42], [9.6, -0.4, 0.5], [-7.4, 7.4, 0.5]].forEach(([x, z, r]) => put(new T.Mesh(blob(r), pick(leafy)), x, r * 0.7, z));
  for (let i = 0; i < 7; i++) put(new T.Mesh(blob(0.55), leafy[2]), HX + 5.0 + i * 0.05, 0.42, -4.6 + i * 0.95);           // живая изгородь
  const fence = (from, to) => { for (let a = from; a < to; a += 0.07) { const x = Math.sin(a) * 11.5, z = Math.cos(a) * 11.5; box(0.1, 0.95, 0.04, M.trim, x, 0.5, z).rotation.y = a; } };
  fence(0.42, 1.3); fence(-1.3, -0.25);
  for (const [a0, a1] of [[0.42, 1.3], [-1.3, -0.25]]) for (const y of [0.3, 0.75]) {
    const pts = []; for (let a = a0; a <= a1 + 0.001; a += 0.05) pts.push(new T.Vector3(Math.sin(a) * 11.52, y, Math.cos(a) * 11.52));
    scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.035, 5), M.trim));
  }

  // ---------- небо и свет
  const starGeo = new T.BufferGeometry(); const sp = [];
  for (let i = 0; i < 560; i++) { const u = Math.random() * Math.PI * 2, v = Math.acos(Math.random() * 0.95 + 0.02), r = 140; sp.push(r * Math.sin(v) * Math.cos(u), r * Math.cos(v), r * Math.sin(v) * Math.sin(u)); }
  starGeo.setAttribute("position", new T.Float32BufferAttribute(sp, 3));
  const stars = new T.Points(starGeo, new T.PointsMaterial({ color: 0xffffff, size: 0.7, sizeAttenuation: true, transparent: true, fog: false })); scene.add(stars);
  const orbMat = new T.MeshBasicMaterial({ color: 0xf2f0e4, fog: false });
  const orb = new T.Mesh(new T.SphereGeometry(4.5, 24, 24), orbMat); orb.position.set(-40, 48, -90); scene.add(orb);
  const hemi = new T.HemisphereLight(0x6f86c9, 0x1a1c22, 0.7); scene.add(hemi);
  const sun = new T.DirectionalLight(0xa9c0ff, 1.0); sun.position.set(-14, 22, 12); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 }); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.03; scene.add(sun);
  // небо — вертикальный градиент: темнее в зените, светлее и теплее у горизонта
  const skyCanvas = document.createElement("canvas"); skyCanvas.width = 4; skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext("2d"), skyTex = new T.CanvasTexture(skyCanvas);
  skyTex.encoding = T.sRGBEncoding; scene.background = skyTex;
  let skyKey = "";
  function paintSky(top, horizon) {
    const key = top.getHexString() + horizon.getHexString();
    if (key === skyKey) return;
    skyKey = key;
    const g = skyCtx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#" + top.getHexString()); g.addColorStop(0.5, "#" + top.clone().lerp(horizon, 0.45).getHexString()); g.addColorStop(0.82, "#" + horizon.getHexString()); g.addColorStop(1, "#" + horizon.getHexString());
    skyCtx.fillStyle = g; skyCtx.fillRect(0, 0, 4, 256); skyTex.needsUpdate = true;
  }
  const alarmLight = new T.PointLight(0xff3b3b, 0, 16, 2); alarmLight.position.set(PX, 7.9, PZ); scene.add(alarmLight);

  // ---------- потоки энергии: светящиеся частицы бегут по проводам
  const dotTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.75)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const flow = (curve, color, count) => {
    const m = new T.SpriteMaterial({ map: dotTex, color, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const sprites = []; for (let i = 0; i < count; i++) { const s = new T.Sprite(m); scene.add(s); sprites.push(s); }
    return { curve, m, sprites, power: 0, reverse: false, phase: 0, shown: 0 };
  };
  // мягкий ореол вокруг луны и солнца
  const halo = new T.Sprite(new T.SpriteMaterial({ map: dotTex, color: 0xbcd0ff, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  halo.position.copy(orb.position); halo.scale.setScalar(46); scene.add(halo);
  const flows = { grid: flow(gridCurve, 0x4b97f0, 9), home: flow(homeCurve, 0xffa04a, 14), bat: flow(batCurve, 0x25c28a, 4) };

  // ---------- состояние, плавно догоняющее данные
  const S = { day: 0, dayT: 0, lit: 0.9, litT: 0.9, off: 0, offT: 0, soc: 100, mode: "grid", intro: still || opts.intro === false ? 0 : 1 };
  const horizon = { night: new T.Color(0x1c2a55), day: new T.Color(0xd6eaff), black: new T.Color(0x0b0508) }, hz = new T.Color();
  const sky = { night: new T.Color(0x0a0f22), day: new T.Color(0x86bdf2), black: new T.Color(0x030305) };
  const tmp = new T.Color(), c1 = new T.Color(), c2 = new T.Color();
  window.updateScene = (d, off) => {
    const pvOn = !!(d.pv && d.pv.show); for (const m of pvPanels) m.visible = pvOn;
    const n = d.now, hour = (n.device_time ? new Date(n.device_time) : new Date()).getHours() + new Date().getMinutes() / 60;
    S.dayT = params.get("sky") === "day" ? 1 : params.get("sky") === "night" ? 0 : Math.max(0, Math.min(1, Math.min(hour - 6.5, 17.5 - hour)));
    S.litT = n.load_w < 20 ? 0.03 : 0.45 + Math.min(1.3, n.load_w / 1400);
    S.offT = off ? 1 : 0; S.soc = n.soc;
    flows.grid.power = n.grid_ok ? n.grid_w : 0;
    flows.home.power = n.load_w;
    flows.bat.power = n.bat === "charge" ? n.charge_w : n.bat === "discharge" ? n.discharge_w : 0;
    flows.bat.reverse = n.bat === "charge";                // кривая идёт от батареи к инвертору; при заряде — в обратную сторону
    S.mode = d.stale ? "stale" : off ? "battery" : n.bat === "charge" ? "charge" : "grid";
  };

  // ---------- камера: медленно покачивается, палец по сцене её поворачивает
  let userAz = 0, dragging = null;
  const gl = $("#gl");
  if (opts.interactive !== false) gl.addEventListener("pointerdown", (e) => { dragging = { x: e.clientX, az: userAz }; gl.setPointerCapture(e.pointerId); });
  gl.addEventListener("pointermove", (e) => { if (dragging) userAz = dragging.az + (e.clientX - dragging.x) * 0.006; });
  ["pointerup", "pointercancel"].forEach((ev) => gl.addEventListener(ev, () => { dragging = null; }));
  function resize() {
    const w = W(), h = H();
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.setViewOffset(w, h, w * opts.offsetX, h * opts.offsetY, w, h);   // дом — фон в левой части, справа информация
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize); resize();
  if (host && window.ResizeObserver) new ResizeObserver(resize).observe(host);

  const chips = [[$("#cGrid"), new T.Vector3(PX, 8.4, PZ)], [$("#cHome"), new T.Vector3(HX + 0.3, RIDGE + 1.0, 0)], [$("#cBat"), new T.Vector3(SX, 3.3 * K + 0.5, SZ)], [$("#cPv"), new T.Vector3(HX + 2.4, RIDGE + 0.2, -1.6)]];
  const v = new T.Vector3(), clock = new T.Clock();
  for (let i = chips.length - 1; i >= 0; i--) if (!chips[i][0]) chips.splice(i, 1);   // в виджете подписей на сцене нет
  const ledColors = { grid: 0x4b97f0, charge: 0x25c28a, battery: 0xfab219, stale: 0x555555 };
  let lastFrame = 0, offApplied = false;

  renderer.setAnimationLoop((ms) => {
    if (opts.frameMs && ms - lastFrame < opts.frameMs) return;   // ограничение частоты — только где попросили (старый Android)
    lastFrame = ms;
    const dt = Math.min(0.1, clock.getDelta()), t = clock.elapsedTime, k = still ? 1 : 1 - Math.pow(0.5, dt / 1.4);
    S.day += (S.dayT - S.day) * k; S.lit += (S.litT - S.lit) * k; S.off += (S.offT - S.off) * k;
    if (!dragging) userAz *= 1 - Math.min(1, dt * 0.08);
    const dim = 1 - S.off * 0.72;                                // при отключении мир вокруг гаснет

    tmp.copy(sky.night).lerp(sky.day, S.day).lerp(sky.black, S.off * 0.92);
    hz.copy(horizon.night).lerp(horizon.day, S.day).lerp(horizon.black, S.off * 0.9);
    c1.setRGB(Math.round(tmp.r * 48) / 48, Math.round(tmp.g * 48) / 48, Math.round(tmp.b * 48) / 48); c2.setRGB(Math.round(hz.r * 48) / 48, Math.round(hz.g * 48) / 48, Math.round(hz.b * 48) / 48);
    paintSky(c1, c2); scene.fog.color.copy(hz);
    halo.material.opacity = (0.32 + S.day * 0.2) * (1 - S.off * 0.6); halo.material.color.set(0xbcd0ff).lerp(c1.set(0xfff0c0), S.day);
    S.intro += (0 - S.intro) * (still ? 1 : 1 - Math.pow(0.5, dt / 0.75));                    // камера «прилетает» к дому при запуске
    stars.material.opacity = Math.min(1, (1 - S.day) * 0.9 + S.off * 0.6);
    orbMat.color.set(0xf2f0e4).lerp(c1.set(0xfff3b0), S.day).multiplyScalar(1 - S.off * 0.5);
    hemi.intensity = (0.3 + S.day * 0.45) * dim; hemi.color.set(0x6f86c9).lerp(c1.set(0xdcecff), S.day); hemi.groundColor.set(0x1a1c22).lerp(c2.set(0x5c6b48), S.day);
    sun.intensity = (0.42 + S.day * 0.7) * dim; sun.color.set(0xa9c0ff).lerp(c1.set(0xfff2d6), S.day);
    renderer.toneMappingExposure = 1.15 - S.day * 0.3;

    const night = Math.min(1, 1 - S.day * 0.82 + S.off * 0.8);
    glass.emissiveIntensity = S.lit * (0.75 + night * 1.5);
    homeLight.intensity = S.lit * night * 3.6; sideLight.intensity = S.lit * night * 2.6; lampMat.emissiveIntensity = S.lit > 0.1 ? 2.2 : 0.05;
    const street = (1 - S.off) * (1 - S.day * 0.82); streetMat.emissiveIntensity = 0.05 + street * 3; streetLight.intensity = street * 3.2;
    alarmLight.intensity = S.off * (1.6 + Math.sin(t * 1.4) * 1.2);
    wireMat.emissive.setRGB(S.off * (0.25 + 0.2 * Math.sin(t * 1.4)), 0, 0);
    ledMat.emissive.setHex(ledColors[S.mode]); ledLight.color.setHex(ledColors[S.mode]); ledMat.emissiveIntensity = 2.4 + Math.sin(t * 2.2) * 1.1; ledLight.intensity = S.mode === "stale" ? 0.1 : 1.1 + S.off;
    const lit = Math.ceil(S.soc / 20), cellColor = S.soc <= 20 ? 0xef4d4d : S.soc <= 50 ? 0xfab219 : 0x25c28a;
    cells.forEach((m, i) => { m.emissive.setHex(cellColor); m.emissiveIntensity = i < lit ? 1.6 + (i === lit - 1 ? Math.sin(t * 1.8) * 0.8 : 0) : 0.04; });
    batLight.color.setHex(cellColor); batLight.intensity = 0.7 + S.off * 1.6;
    screenMat.emissive.setHex(ledColors[S.mode]);
    homeMat.emissiveIntensity = flows.home.shown * (0.55 + 0.25 * Math.sin(t * 2.4));

    for (const f of Object.values(flows)) {
      const want = f.power >= 20 ? 1 : 0; f.shown += (want - f.shown) * k; f.m.opacity = f.shown;
      f.phase += dt * (0.07 + Math.min(1, f.power / 2500) * 0.28);
      const size = 0.62 + Math.min(1, f.power / 3000) * 0.45;
      f.sprites.forEach((s, i) => { let u = (f.phase + i / f.sprites.length) % 1; if (f.reverse) u = 1 - u; f.curve.getPointAt(u, s.position); s.scale.setScalar(size * (0.75 + 0.25 * Math.sin(t * 3 + i))); });
    }

    // при отключении камера подъезжает ближе к дому и батарее
    const az = (opts.azimuth ?? 0.62) + Math.sin(t / 11) * (opts.sway ?? 0.24) + userAz - S.off * 0.2 - S.intro * 1.3, el = 0.36 + Math.sin(t / 17) * 0.03 - S.off * 0.05 + S.intro * 0.5, r = opts.radius - S.off * opts.zoomOff + S.intro * opts.radius * 0.9;
    if (opts.target) target.set(opts.target[0], opts.target[1], opts.target[2]);   // раскладка могла смениться (поворот телефона)
    v.set(target.x + S.off * 0.8, target.y - S.off * 0.2, target.z + S.off * 0.4);
    camera.position.set(v.x + r * Math.cos(el) * Math.sin(az), v.y + r * Math.sin(el), v.z + r * Math.cos(el) * Math.cos(az));
    camera.lookAt(v);
    if (S.off > 0.001 || offApplied) { offApplied = S.off > 0.001; camera.setViewOffset(W(), H(), W() * (opts.offsetX + opts.offsetOff * S.off), H() * opts.offsetY, W(), H()); }
    renderer.render(scene, camera);

    const w = W(), h = H();
    for (const [el2, pos] of chips) { v.copy(pos).project(camera); const half = el2.offsetWidth / 2 + 6; el2.style.left = Math.max(half, Math.min(w - half, ((v.x + 1) / 2) * w)) + "px"; el2.style.top = ((1 - v.y) / 2) * h + "px"; }
  });
};
