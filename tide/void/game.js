"use strict";
const T = THREE,
  $ = (id) => document.getElementById(id),
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(50, 1, 0.1, 250);
let renderer;
try {
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
} catch (e) {
  $("menu").textContent = "WebGL을 지원하는 브라우저에서 열어 주세요.";
  throw e;
}
document.body.prepend(renderer.domElement);
let width,
  height,
  quality = 1,
  slowFrames = 0;
function resize() {
  cam.aspect = innerWidth / innerHeight;
  height = Math.max(14, 19 / cam.aspect);
  width = height * cam.aspect;
  cam.fov = (360 / Math.PI) * Math.atan(height / 32);
  cam.position.z = 16;
  cam.updateProjectionMatrix();
  renderer.setPixelRatio(
    Math.min(devicePixelRatio, 1.6, 1500 / Math.max(innerWidth, innerHeight)) *
      quality,
  );
  renderer.setSize(innerWidth, innerHeight);
}
onresize = resize;
resize();
scene.add(new T.HemisphereLight(0xcfeaff, 0x443766, 2));
for (let [x, y, z, c] of [
  [4, 6, 2, 0xffead1],
  [-5, 2, -6, 0x49caff],
]) {
  let light = new T.DirectionalLight(c, 2.3);
  light.position.set(x, y, z);
  scene.add(light);
}
const stars = new T.BufferGeometry();
stars.setAttribute(
  "position",
  new T.Float32BufferAttribute(
    Array.from({ length: 5400 }, () => Math.random() * 180 - 90),
    3,
  ),
);
const dust = new T.Points(
  stars,
  new T.PointsMaterial({ color: 0xd4efff, size: 0.095 }),
);
scene.add(dust);
const sphere = new T.SphereGeometry(1, 32, 20),
  rock = new T.IcosahedronGeometry(1, 0),
  ring = new T.TorusGeometry(1, 0.045, 7, 48),
  diamond = new T.OctahedronGeometry(),
  box = new T.BoxGeometry(),
  materials = new Map();
function part(parent, geo, color, x, y, z, w, h = w, d = w, glow = false) {
  let key = color + "-" + glow;
  if (!materials.has(key))
    materials.set(
      key,
      glow
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshStandardMaterial({
            color,
            metalness: 0.38,
            roughness: 0.42,
            side: T.DoubleSide,
          }),
    );
  let m = new T.Mesh(geo, materials.get(key));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  parent.add(m);
  return m;
}
const ship = new T.Group();
scene.add(ship);
const white = 0xdeeaf7,
  dark = 0x21314a,
  ice = 0x65ffff,
  red = 0xff4664,
  gold = 0xffba46;
const paint = new T.MeshStandardMaterial({ color: gold });
function trim(...args) {
  part(ship, ...args).material = paint;
}
// Shared procedural surfaces and additive engine sprites
function texture(n, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = n;
  draw(c.getContext("2d"), n);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const flare = new T.SpriteMaterial({
  map: texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    ["#ffffff", "#65ffffbb", "#158bff44", "#005aff00"].forEach((v, i) =>
      g.addColorStop([0, 0.12, 0.38, 1][i], v),
    );
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }),
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
});
function glow(parent, x, y, z, size, mat = flare) {
  const a = new T.Sprite(mat);
  a.position.set(x, y, z);
  a.scale.setScalar(size);
  parent.add(a);
  return a;
}
const plasma = flare.clone();
plasma.color.set(0xff314b);
const skin = texture(512, (c) => {
  c.fillStyle = "#667991";
  c.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64)
    for (let x = 0; x < 512; x += 128) {
      c.fillStyle = ["#fafafa", "#dce4ee", "#f0f5fc"][(x / 128 + y / 64) % 3];
      c.fillRect(x + 1, y + 1, 127, 63);
      c.fillStyle = "#8692a4";
      c.fillRect(x + 9, y + 6, 14, 3);
    }
});
const alloy = new T.MeshStandardMaterial({
  map: skin,
  roughness: 0.34,
  metalness: 0.36,
  side: T.DoubleSide,
});
function plate(points, y, thickness, material) {
  const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)));
  const geo = new T.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelSegments: 1,
    bevelSize: 0.014,
    bevelThickness: 0.014,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * 0.38 + 0.5, uv.getY(i) * 0.31 + 0.42);
  const mesh = new T.Mesh(geo, material);
  ship.add(mesh);
}
const graphite = new T.MeshStandardMaterial({
  color: 0x263750,
  roughness: 0.4,
  metalness: 0.45,
});
const jets = [];
plate(
  [
    [-0.06, -2.1],
    [0.06, -2.1],
    [0.39, -0.38],
    [0.29, 0.94],
    [-0.29, 0.94],
    [-0.39, -0.38],
  ],
  -0.09,
  0.18,
  alloy,
);
const bands = texture(512, (c, n) => {
  for (let y = 0; y < n; y++) {
    let v =
      181 +
      34 * Math.sin(y * 0.062) +
      18 * Math.cos(y * 0.31) +
      12 * Math.sin(y * 1.21) +
      9 * Math.cos(y * 3);
    c.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
    c.fillRect(0, y, n, 1);
  }
  const src = c.getImageData(0, 0, n, n),
    out = c.createImageData(n, n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x * Math.PI) / 256;
      let h = Math.round(
        y +
          6 * Math.sin(u * 3 + y * 0.05) +
          3 * Math.cos(u * 8 + y * 0.12) +
          1.4 * Math.sin(u * 23 + y * 0.45),
      );
      let i = (y * n + x) * 4,
        b =
          src.data[((h + n) % n) * n * 4 + x * 4] +
          8 * Math.sin(x * 27 + y * 19);
      out.data[i] = out.data[i + 1] = out.data[i + 2] = b;
      out.data[i + 3] = 255;
    }
  c.putImageData(out, 0, 0);
});
const worlds = [0x75baff, 0xff985b, 0x68ffdf, 0xc898ff].map(
  (color) => new T.MeshStandardMaterial({ color, map: bands, roughness: 0.88 }),
);
const atmosphere = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  vertexShader:
    "varying float edge; void main(){vec4 p=modelViewMatrix*vec4(position,1.);edge=pow(1.-max(0.,dot(normalize(normalMatrix*normal),normalize(-p.xyz))),3.);gl_Position=projectionMatrix*p;}",
  fragmentShader:
    "varying float edge;void main(){gl_FragColor=vec4(.34,.75,1.,edge);}",
});
const belt = new T.RingGeometry(1.12, 1.65, 96, 1);
const beltMat = new T.ShaderMaterial({
  side: T.DoubleSide,
  transparent: true,
  depthWrite: false,
  vertexShader:
    "varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader:
    "varying vec2 v;void main(){float r=length(v);float a=(.46+.13*sin(150.*r)+.11*sin(440.*r))*smoothstep(1.12,1.26,r)*(1.-smoothstep(1.52,1.65,r));if(abs(r-1.45)<.012)a*=.05;gl_FragColor=vec4(.85,.83,.77,a);}",
});
const debris = new T.IcosahedronGeometry(1, 3);
const pos = debris.attributes.position;
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i),
    y = pos.getY(i),
    z = pos.getZ(i);
  const r =
    0.94 +
    0.1 * Math.sin(x * 6 + y * 4) * Math.cos(z * 7) +
    0.05 * Math.sin(y * 30 + x * 20);
  pos.setXYZ(i, x * r, y * r, z * r);
}
debris.computeVertexNormals();
part(ship, diamond, white, 0, 0, -0.35, 0.42, 0.35, 1.85);
part(ship, sphere, dark, 0, 0.24, -0.39, 0.245, 0.18, 0.68);
part(ship, sphere, 0x0287b7, 0, 0.32, -0.4, 0.19, 0.14, 0.54);
for (let s of [-1, 1]) {
  const side = (pts) => pts.map(([x, z]) => [x * s, z]);
  plate(
    side([
      [0.23, -0.84],
      [1.56, 0.64],
      [1.56, 1.07],
      [0.32, 0.75],
    ]),
    -0.05,
    0.1,
    graphite,
  );
  plate(
    side([
      [0.28, -0.76],
      [1.49, 0.62],
      [1.49, 0.87],
      [0.4, 0.55],
    ]),
    0.05,
    0.035,
    alloy,
  );
  plate(
    side([
      [0.61, -0.36],
      [1.46, 0.515],
      [1.46, 0.63],
      [0.61, -0.19],
    ]),
    0.087,
    0.01,
    paint,
  );
  plate(
    side([
      [0.7, 0.55],
      [1.32, 0.77],
      [1.32, 0.83],
      [0.7, 0.69],
    ]),
    0.087,
    0.01,
    graphite,
  );
  for (let j = 0; j < 4; j++)
    part(ship, box, dark, s * 0.44, 0.305, 0.08 + j * 0.086, 0.21, 0.03, 0.041);
  for (let j = 0; j < 3; j++) {
    const nozzle = part(
      ship,
      new T.CylinderGeometry(0.205 - j * 0.017, 0.212 - j * 0.017, 0.113, 16),
      j === 1 ? 0x74869c : dark,
      s * 0.44,
      0,
      0.84 + j * 0.104,
      1,
    );
    nozzle.rotation.x = Math.PI / 2;
  }
  jets.push(glow(ship, s * 0.44, 0, 1.32, 1));
  glow(ship, s * 1.53, 0.02, 1.3, 0.36);
  part(ship, diamond, dark, s * 1.53, 0.02, 0.86, 0.095, 0.105, 0.52);
  part(ship, sphere, ice, s * 1.53, 0.02, 1.17, 0.05, 0.05, 0.18, true);
  part(ship, sphere, dark, 0.44 * s, 0, 0.22, 0.245, 0.25, 0.97);
  part(ship, sphere, white, 0.44 * s, 0.09, 0.05, 0.22, 0.22, 0.84);
  trim(box, gold, s * 0.52, 0.34, 0.67, 0.072, 0.56, 0.32);
  ship.children.at(-1).rotation.z = -s * 0.4;
  part(ship, ring, ice, 0.44 * s, 0, 1.05, 0.17, 0.17, 0.17, true);
  part(ship, sphere, ice, 0.44 * s, 0, 1.16, 0.106, 0.106, 0.28, true);
  part(ship, sphere, 0xffffff, 0.44 * s, 0, 1.23, 0.074, 0.074, 0.25, true);
}
const bubble = part(ship, sphere, ice, 0, 0, 0, 1.85);
bubble.material = new T.MeshBasicMaterial({
  color: ice,
  transparent: true,
  opacity: 0.2,
  depthWrite: false,
});
bubble.visible = false;
const names =
  "지구 궤도|달의 뒷면|화성 전선|목성 폭풍|토성의 고리|얼음 행성|붉은 성운|웜홀|블랙홀|외계 문명|별의 잔해|공허의 중심".split(
    "|",
  );
const skies =
  "lunar-orbit asteroid-belt accretion-disk ringed-giant ringed-giant lunar-orbit event-horizon distortion-tunnel accretion-disk distortion-tunnel asteroid-belt event-horizon".split(
    " ",
  );
const items = ["실드", "삼중탄", "감속", "EMP", "관통", "유령", "수리", "충전"],
  desc = [
    "5초간 모든 피해 차단",
    "8초간 세 방향 사격",
    "6초간 적과 장애물 감속",
    "적탄 제거 및 4초간 적 정지",
    "8초간 장갑과 운석 관통",
    "6초간 행성·운석·함선 통과",
    "즉시 체력 +2, 가득 차면 에너지 +30",
    "즉시 초신성 에너지 +45",
  ],
  colors = [
    ice,
    gold,
    0xc098ff,
    0x75aaff,
    0xff77b9,
    0x8dffcb,
    0x54ff94,
    0xffe665,
  ];
const fleet = ["AERO", "LYNX", "HALO", "ONYX", "VEGA", "NOVA"];
let save = { best: {}, craft: 0, credits: 0, mods: [0, 0, 0], seen: {} };
try {
  Object.assign(save, JSON.parse(localStorage.void3d));
} catch {}
function persist() {
  try {
    localStorage.void3d = JSON.stringify(save);
  } catch {}
}
let mode = "home",
  level = 0,
  infinite = false,
  objects = [],
  keys = {},
  drag,
  clock = 0,
  run,
  hp,
  energy,
  score,
  kills,
  slots,
  timers,
  fire,
  dodge,
  grace,
  notice,
  until,
  boss,
  nextEnemy,
  nextRock,
  nextItem,
  nextPlanet,
  tx,
  ty;
const menu = $("menu"),
  hud = $("hud"),
  buttons = [...$("actions").children];
function screen(html) {
  resetInput();
  menu.hidden = false;
  hud.hidden = true;
  menu.innerHTML =
    "<section><small>V B　 /　 FLIGHT SYSTEM　 01</small>" +
    html +
    "</section>";
  keys = {};
  drag = null;
}
function btn(label, action, cls = "") {
  return (
    '<button class="' +
    cls +
    '" onclick="' +
    action +
    '">' +
    label +
    "</button>"
  );
}
function sky(n) {
  document.body.style.backgroundImage =
    "linear-gradient(#02061612,#02061655),url(" + skies[n] + ".webp)";
}
const kits = fleet.map((_, i) => {
  const mount = new T.Group();
  ship.add(mount);
  for (const s of [-1, 1]) {
    const fin = (x, y, z, w, h, l, pitch, sweep, mat = alloy) => {
      const mesh = part(mount, diamond, white, s * x, y, z, w, h, l);
      mesh.material = mat;
      mesh.rotation.set(pitch, s * sweep, 0);
    };
    switch (i) {
      case 0:
        fin(0.31, 0.04, -1, 0.12, 0.05, 0.41, 0, 0.9, paint);
        break;
      case 1:
        fin(1.18, 0, -0.18, 0.18, 0.19, 1.25, 0, 0, graphite);
        fin(1.18, 0.1, -0.49, 0.09, 0.09, 1, 0, 0, paint);
        glow(mount, s * 1.18, 0, 1, 0.55);
        break;
      case 2:
        fin(0.89, 0.19, 0.06, 0.52, 0.32, 1.14, 0, 0.28);
        fin(0.92, 0.39, 0.13, 0.26, 0.15, 0.86, 0, 0.28, paint);
        fin(0.94, 0.05, 0.91, 0.34, 0.28, 0.36, 0, 0, graphite);
        break;
      case 3:
        for (const sign of [-1, 1]) {
          fin(
            0.82,
            sign * 0.36,
            0.19,
            0.225,
            0.12,
            1.08,
            -sign * 0.53,
            1.06,
            graphite,
          );
          fin(
            0.82,
            sign * 0.43,
            0.19,
            0.124,
            0.08,
            1.08,
            -sign * 0.53,
            1.06,
            paint,
          );
        }
        break;
      case 4:
        fin(0.98, 0.08, -0.45, 0.21, 0.084, 1.22, 0, -0.56);
        fin(1.02, 0.148, -0.45, 0.076, 0.04, 1.18, 0, -0.56, paint);
        break;
      case 5:
        const coil = part(
          mount,
          ring,
          ice,
          s * 0.84,
          0.08,
          0.46,
          0.61,
          0.61,
          0.61,
          true,
        );
        coil.rotation.x = 1.1;
        coil.material = paint;
        fin(0.84, 0.1, 0.48, 0.15, 0.23, 0.85, 0, 0, graphite);
        glow(mount, s * 0.84, 0.23, 0.63, 0.96);
    }
  }
  return mount;
});
function fitCraft() {
  paint.color.set(colors[save.craft]);
  kits.forEach((g, i) => (g.visible = save.craft === i));
}
const bosses = ["일식의 감시자", "빙하 군주", "중력 포식자", "공허의 심장"];
function crown(o) {
  const rank = Math.floor(level / 3),
    count = 6 + rank * 2;
  o.rank = rank;
  o.volley = 0;
  o.rotor = new T.Group();
  o.m.add(o.rotor);
  for (let j = 0; j < count; j++) {
    const pivot = new T.Group();
    pivot.rotation.z = (j * Math.PI * 2) / count;
    o.rotor.add(pivot);
    const wing = part(
      pivot,
      diamond,
      0x826999,
      0,
      0.99,
      -0.23,
      0.28,
      0.71,
      0.32,
    );
    wing.rotation.x = 0.36;
    wing.rotation.z = 0.29;
    part(
      pivot,
      diamond,
      0xff526c,
      0.03,
      1.09,
      0.02,
      0.045,
      0.39,
      0.07,
      true,
    ).rotation.z = 0.29;
    part(pivot, rock, 0x363052, 0, 0.71, 0.08, 0.29, 0.27, 0.23);
  }
  glow(o.m, 0, 0, 0.93, 2.4, plasma);
}
function barrage(o) {
  const phase = o.hp <= o.total / 2;
  const spread = (o.rank + o.volley++) % 4;
  const count = phase ? 5 : 3;
  for (let j = 0; j < count; j++) {
    const f = (j - (count - 1) / 2) * 1.85;
    const angle = [0, Math.PI / 2, 0.67, -0.67][spread];
    shot(o, f * Math.cos(angle), f * Math.sin(angle));
  }
  tone(180, 48, 0.28);
  o.lock = null;
  o.cool = phase ? 1.38 : 1.85;
}

function home() {
  mode = "home";
  cam.position.y = 0;
  clearField();
  sky(3);
  fitCraft();
  bubble.visible = false;
  screen(
    "<h1>VOID<br><span>BREAKER</span></h1><p>행성을 피하고 외계 함대를 돌파하세요.<br>" +
      controls +
      "</p>" +
      btn("출격　↗", "start(" + level + ")", "primary") +
      btn("항로 선택", "routes()") +
      btn("격납고", "hangar()") +
      "<br>" +
      btn("아이템 · 도감", "guide()") +
      btn("무한 생존", "start(0,true)") +
      "<footer>만든 사람 손준호　 ·　 " +
      fleet[save.craft] +
      "　 /　 " +
      names[level] +
      "</footer>",
  );
}
function routes() {
  screen(
    '<h2>항로 선택</h2><div class="grid">' +
      names
        .map((v, i) =>
          btn(
            i +
              1 +
              " " +
              v +
              "<br>" +
              (i % 3 === 2 ? " ◆ 보스 " : " ") +
              (save.best[i] || 0),
            "start(" + i + ")",
            i === level ? "on" : "",
          ),
        )
        .join("") +
      "</div>" +
      btn("돌아가기", "home()"),
  );
}
function hangar() {
  fitCraft();
  screen(
    "<h2>격납고　" +
      save.credits +
      ' ◈</h2><div class="grid">' +
      fleet
        .map((v, i) =>
          btn(
            v + " · " + ["균형", "연사", "장갑", "회피", "기동", "충전"][i],
            "choose(" + i + ")",
            save.craft === i ? "on" : "",
          ),
        )
        .join("") +
      "</div><p>격추당 1 ◈　 /　 강화 비용 5 ◈</p>" +
      ["화력", "장갑", "기동"]
        .map((v, i) => btn(v + " " + save.mods[i] + "/3", "upgrade(" + i + ")"))
        .join("") +
      "<br>" +
      btn("돌아가기", "home()"),
  );
}
function choose(i) {
  save.craft = i;
  persist();
  hangar();
}
function upgrade(i) {
  if (save.credits >= 5 && save.mods[i] < 3) {
    save.credits -= 5;
    save.mods[i]++;
    persist();
    hangar();
  }
}
function guide() {
  screen(
    "<h2>보급품 · 외계 도감</h2><p>1 · 2 또는 슬롯 터치로 사용　/　가득 차면 즉시 발동<br>" +
      items
        .map(
          (v, i) =>
            '<b style="color:#' +
            colors[i].toString(16) +
            '">' +
            v +
            "</b>　" +
            desc[i],
        )
        .join("<br>") +
      "<br>Space · 두 번 탭　회피　 /　 E　초신성<br>" +
      ["정찰기 · 직진", "추적자 · 추격", "수호자 · 장갑", "모선 · 탄막"]
        .map((v, i) => (save.seen[i] ? v : "???"))
        .join("　") +
      "</p>" +
      btn("돌아가기", mode === "pause" ? "pauseMenu()" : "home()"),
  );
}
function clearField() {
  for (let o of objects) {
    scene.remove(o.m);
    o.label?.remove();
  }
  objects = [];
}
function start(n, endless = false) {
  resetInput();
  if (window.AudioContext) {
    audio ??= new AudioContext();
    audio.resume();
  }
  tap = null;
  $("boss").hidden = $("mark").hidden = true;
  clearField();
  level = n;
  infinite = endless;
  sky(n);
  mode = "play";
  menu.hidden = true;
  hud.hidden = false;
  measureControls();
  finale = impact = beat = nextNote = 0;
  run = score = kills = fire = dodge = grace = until = tx = ty = 0;
  energy = 50;
  slots = [0, null];
  timers = Array(6).fill(0);
  hp = maxHP();
  boss = null;
  nextEnemy = 1;
  nextRock = 3;
  nextPlanet = 6;
  nextItem = 0.1;
  ship.position.set(0, 0, 0);
  ship.rotation.set(0, 0, 0);
  ship.scale.setScalar(0.84);
  cam.position.y = 1.55;
  cam.updateMatrixWorld();
  keys = {};
  drag = null;
  notice = "";
}
function maxHP() {
  return 5 + save.mods[1] + (save.craft === 2 ? 2 : 0);
}
function finish(win) {
  mode = "end";
  let id = infinite ? "endless" : level;
  save.best[id] = Math.max(save.best[id] || 0, score);
  save.credits += kills;
  persist();
  screen(
    "<h2>" +
      (win ? "항로 돌파" : "비행 종료") +
      "</h2><p>" +
      names[level] +
      "　 /　 " +
      score +
      " 점　 ·　 최고 " +
      save.best[id] +
      "<br>격추 " +
      kills +
      "　 +" +
      kills +
      " ◈</p>" +
      (win && level < 11 ? btn("다음 항로", "start(level+1)", "primary") : "") +
      btn("재도전", "start(level,infinite)") +
      btn("메인", "home()"),
  );
}
function soundSwitch() {
  save.muted = !save.muted;
  persist();
  pauseMenu();
}
function pauseMenu() {
  mode = "pause";
  screen(
    "<h2>일시정지</h2>" +
      (mobile
        ? btn(
            "감도 " +
              { 1: "낮음", 1.45: "보통", 1.9: "높음" }[
                save.sensitivity ?? 1.45
              ],
            "sensitivity()",
          )
        : "") +
      btn(save.musicOff ? "음악 켜기" : "음악 끄기", "musicSwitch()") +
      btn(save.muted ? "소리 켜기" : "소리 끄기", "soundSwitch()") +
      btn("계속", "resume()", "primary") +
      btn("아이템 · 도감", "guide()") +
      btn("다시 시작", "start(level,infinite)") +
      btn("메인", "home()"),
  );
}
function resume() {
  mode = "play";
  hud.hidden = false;
  measureControls();
  menu.hidden = true;
}
$("pause").onclick = pauseMenu;
onblur = () => {
  if (mode === "play") pauseMenu();
};
const mobile = navigator.maxTouchPoints > 0;
const controls = mobile
  ? "한 손 드래그로 이동 · 두 번 탭으로 회피"
  : "드래그 · WASD 이동　/　자동 사격";
let tap = null;
function resetInput() {
  drag = null;
  tap = null;
  keys = {};
  $("stick").hidden = true;
}
const surface = renderer.domElement;
surface.onpointerdown = (e) => {
  if (mode !== "play" || drag || finale) return;
  const x = e.clientX,
    y = e.clientY;
  drag = {
    id: e.pointerId,
    x,
    y,
    startX: x,
    startY: y,
    start: e.timeStamp,
    moved: false,
  };
  surface.setPointerCapture(e.pointerId);
  if (e.pointerType === "touch") {
    const stick = $("stick");
    stick.hidden = false;
    stick.style.left = x + "px";
    stick.style.top = y + "px";
    stick.firstChild.style.transform = "";
  }
};
surface.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return;
  const gain = e.pointerType === "touch" ? (save.sensitivity ?? 1.45) : 1;
  const dx = e.clientX - drag.startX,
    dy = e.clientY - drag.startY;
  const length = Math.hypot(dx, dy);
  if (length > 9) drag.moved = true;
  const k = Math.min(1, 24 / Math.max(1, length));
  $("stick").firstChild.style.transform =
    "translate(" + dx * k + "px," + dy * k + "px)";
  tx = clamp(tx + (((e.clientX - drag.x) * width) / innerWidth) * gain, 7);
  ty = Math.max(
    -3.1,
    Math.min(4.6, ty - (((e.clientY - drag.y) * height) / innerHeight) * gain),
  );
  drag.x = e.clientX;
  drag.y = e.clientY;
};
surface.onpointerup = (e) => {
  if (drag?.id !== e.pointerId) return;
  const short = !drag.moved && e.timeStamp - drag.start < 230;
  if (
    short &&
    tap &&
    e.timeStamp - tap.time < 310 &&
    Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 42
  ) {
    use(2);
    tap = null;
  } else tap = short ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null;
  drag = null;
  $("stick").hidden = true;
};
surface.onlostpointercapture = surface.onpointercancel = (e) => {
  if (drag?.id === e.pointerId) resetInput();
};
function sensitivity() {
  save.sensitivity = { 1.45: 1.9, 1.9: 1, 1: 1.45 }[save.sensitivity ?? 1.45];
  persist();
  pauseMenu();
}
let reserved = 63;
function measureControls() {
  if (!hud.hidden)
    reserved = innerHeight - $("actions").getBoundingClientRect().top + 4;
}
let portrait = innerHeight > innerWidth;
addEventListener("resize", () => {
  const now = innerHeight > innerWidth;
  if (now !== portrait) {
    resetInput();
    if (mode === "play") pauseMenu();
  }
  measureControls();
  portrait = now;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && mode === "play") pauseMenu();
});
onkeydown = (e) => {
  if (e.repeat) return;
  if (e.code === "Escape") {
    if (mode === "play") pauseMenu();
    else if (mode === "pause") resume();
    return;
  }
  if (mode !== "play") return;
  keys[e.code] = 1;
  let i = ["Digit1", "Digit2", "Space", "KeyE", "ShiftLeft"].indexOf(e.code);
  if (i >= 0) {
    e.preventDefault();
    use(i === 4 ? 0 : i);
  }
};
onkeyup = (e) => delete keys[e.code];
buttons.forEach((b, i) => (b.onclick = () => use(i)));
function say(msg) {
  notice = msg;
  until = run + 1.5;
}
function charge(n) {
  energy = Math.min(100, energy + n * (save.craft === 5 ? 1.5 : 1));
}
function activate(i) {
  tone(300, 960, 0.25);
  if (i < 6) timers[i] = Math.min(16, timers[i] + [5, 8, 6, 4, 8, 6][i]);
  if (i === 3) for (let o of objects) if (o.kind === "bolt") o.dead = true;
  if (i === 6) {
    if (hp === maxHP()) charge(30);
    else hp = Math.min(maxHP(), hp + 2);
  }
  if (i === 7) charge(45);
  say(items[i] + " · " + desc[i]);
}
function collect(i) {
  tone(550, 1200, 0.24);
  let free = slots.indexOf(null);
  if (i >= 6 || free < 0) activate(i);
  else {
    slots[free] = i;
    say(items[i] + " 보관 · " + (free + 1) + "번");
  }
  score += 50;
}
function use(i) {
  if (mode !== "play" || finale) return;
  if (i < 2) {
    if (slots[i] != null) {
      activate(slots[i]);
      slots[i] = null;
    }
  } else if (i === 2 && dodge <= 0) {
    grace = 1;
    dodge = save.craft === 3 ? 2.6 : 4;
  } else if (i === 3 && energy >= 100) {
    energy = 0;
    burst(ship.position, ice, 17);
    say("초신성");
    for (let o of objects)
      if (o.kind === "bolt" || o.kind === "rock") o.dead = true;
      else if (o.kind === "enemy") hit(o, 15);
  }
}
function spawn(kind, x, y, z, r, label) {
  let m = new T.Group();
  m.position.set(x, y, z);
  scene.add(m);
  let o = { kind, m, p: m.position, r, age: 0 };
  if (label) {
    o.label = document.createElement("i");
    o.label.textContent = label;
    $("labels").append(o.label);
  }
  objects.push(o);
  return o;
}
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let impact = 0,
  finale = 0,
  beat = 0,
  nextNote = 0;
const amber = flare.clone();
amber.color.set(0xffbb66);
function burst(p, c, size) {
  const o = spawn("fx", p.x, p.y, p.z, size);
  o.wave = part(o.m, ring, c, 0, 0, 0, 0.01, 0.01, 0.01, true);
  o.light = glow(
    o.m,
    0,
    0,
    0.1,
    1,
    c === ice ? flare : c === red ? plasma : amber,
  );
  o.fragments = [];
  const count = reduceMotion.matches ? 5 : size > 4 ? 24 : 10;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4,
      v = 0.55 + Math.random() * 0.7;
    const bit = part(
      o.m,
      diamond,
      i % 3 ? c : white,
      0,
      0,
      0,
      0.01,
      0.01,
      0.01,
      true,
    );
    bit.rotation.z = a;
    o.fragments.push({
      bit,
      v,
      dir: new T.Vector3(Math.cos(a), Math.sin(a), Math.sin(i * 7) * 0.4),
    });
  }
  impact = Math.max(impact, size > 4 ? 0.18 : 0.045);
  animateBurst(o);
}
function animateBurst(o) {
  const t = Math.min(1, o.age / (o.r > 4 ? 0.88 : 0.52)),
    r = o.r;
  const radius = r * (1 - (1 - t) ** 3);
  o.wave.visible = t < 0.55;
  o.wave.scale.set(radius, radius, 0.1);
  o.light.scale.setScalar(Math.min(9, r * 2.4) * (1 - t) ** 4);
  for (const { bit, v, dir } of o.fragments) {
    bit.position.copy(dir).multiplyScalar(v * r * Math.sqrt(t));
    const s = Math.min(r, 5) * 0.045 * (1 - t);
    bit.scale.set(s * 3, s, s);
  }
  o.dead = t >= 1;
}
function victory(dt) {
  const prev = finale;
  finale += dt;
  for (const o of objects) {
    if (o.kind === "fx") {
      o.age += dt;
      animateBurst(o);
      o.m.visible = !o.dead;
    } else {
      o.m.visible = false;
      if (o.label) o.label.hidden = true;
    }
  }
  for (const [time, x, y] of [
    [0.12, -2, 1],
    [0.29, 2, -1],
    [0.48, 0, 0],
  ]) {
    if (prev < time && finale >= time) {
      burst(
        boss.p.clone().add(new T.Vector3(x, y, 0)),
        time === 0.48 ? ice : gold,
        time === 0.48 ? 8 : 3,
      );
      tone(135, 32, 0.42);
    }
  }
  if (finale >= 1.45) finish(true);
}
function music() {
  if (
    mode !== "play" ||
    save.muted ||
    save.musicOff ||
    audio?.state !== "running" ||
    audio.currentTime < nextNote
  )
    return;
  const step = beat++ % 32;
  const base = [55, 41.203, 65.406, 48.999][Math.floor(step / 8)];
  if (step % 4 === 0) tone(base, base, 0.82, 0.048, "triangle");
  const pitch = base * [4, 6, 8, 12, 9, 8, 6, 8][step % 8];
  if (boss || step % 2 === 0) tone(pitch, pitch, 0.32, 0.016);
  nextNote = audio.currentTime + (boss?.dead ? 0.34 : boss ? 0.19 : 0.26);
}
function musicSwitch() {
  save.musicOff = !save.musicOff;
  persist();
  pauseMenu();
}
const rnd = (n) => (Math.random() * 2 - 1) * n;
function enemy(t) {
  let big = t === 3,
    o = spawn("enemy", big ? 0 : rnd(6), rnd(3), -61, [1, 1, 1.4, 2.85][t]);
  o.type = t;
  o.hp = o.total = big ? 42 + level * 4 : [2, 3, 6][t];
  o.cool = 1.4;
  o.base = o.p.x;
  save.seen[t] = true;
  let m = o.m;
  m.scale.setScalar(o.r);
  part(m, rock, 0x594068, 0, 0, 0, 0.86, 0.52, 0.64);
  glow(m, 0, 0, 0.74, 1.6, plasma);
  part(m, sphere, red, 0, 0, 0.53, 0.32, 0.19, 0.2, true);
  for (let s of [-1, 1]) {
    part(m, diamond, 0xb28dc9, 0.69 * s, 0, 0.18, 0.32, 0.29, 1.04).rotation.y =
      -s * 0.41;
    part(m, box, red, s * 0.83, 0, 0.41, 0.075, 0.085, 1, true);
  }
  if (t >= 2) part(m, ring, red, 0, 0, 0, 1.1, 1.1, 1.1, true);
  if (big) {
    boss = o;
    crown(o);
  }
}
function hit(o, n) {
  if (o.dead) return;
  o.hp -= n;
  o.flash = 0.08;
  if (o.hp <= 0) {
    tone(320, 55, 0.18);
    o.dead = true;
    burst(o.p, gold, o.r * 2);
    score += o === boss ? 2000 : 150;
    kills++;
    charge(12);
  }
}
function obstacle(planet) {
  let r = planet ? 4.6 : 1.25 + Math.random() * 0.65,
    x = planet ? (Math.random() < 0.5 ? -3 : 3) : rnd(6);
  let o = spawn(planet ? "planet" : "rock", x, rnd(2.5), -68, r);
  part(
    o.m,
    planet ? sphere : debris,
    planet ? [0x6286cd, 0xdf8052, 0x60b3b7, 0xbb89ce][level % 4] : 0x968896,
    0,
    0,
    0,
    r,
  );
  if (planet) {
    o.m.children[0].material = worlds[level % 4];
    part(o.m, sphere, ice, 0, 0, 0, r * 1.018).material = atmosphere;
    const disc = new T.Mesh(belt, beltMat);
    disc.scale.setScalar(r);
    disc.rotation.x = 1.23;
    o.m.add(disc);
    o.m.rotation.z = 0.38;
  }
}
function supply() {
  let i = nextItem < 1 ? 1 : Math.floor(Math.random() * 8),
    o = spawn("item", nextItem < 1 ? 0 : rnd(5), rnd(1.4), -48, 1.9, items[i]);
  o.item = i;
  part(o.m, diamond, colors[i], 0, 0, 0, 0.68, 0.95, 0.68, true);
  part(o.m, ring, colors[i], 0, 0, 0, 1.1, 1.1, 1.1, true);
  o.label.style.color = "#" + colors[i].toString(16);
}
function shot(o, offset, vertical = 0) {
  const target = o.lock || ship.position;
  let p = o.p,
    b = spawn("bolt", p.x, p.y, p.z, 0.41),
    time = Math.max(0.45, -p.z / 16);
  b.vx = (target.x - p.x) / time + offset;
  b.vy = (target.y - p.y) / time + vertical;
  glow(b.m, 0, 0, 0.25, 1.7, plasma);
  part(b.m, sphere, red, 0, 0, 0, 0.29, 0.29, 0.48, true);
}
function autoFire() {
  let p = ship.position,
    target;
  for (let o of objects)
    if (
      o.kind === "enemy" &&
      !o.dead &&
      o.p.z < -1 &&
      o.p.z > -36 &&
      (!target || target.p.z < o.p.z)
    )
      target = o;
  for (let a of timers[1] ? [0, -1, 1] : [0]) {
    let b = spawn("beam", p.x, p.y, -0.9, 0.25);
    b.target = target;
    b.side = a;
    b.pierce = timers[4] > 0;
    b.hits = new Set();
    part(b.m, box, b.pierce ? 0xff87d9 : ice, 0, 0, 0, 0.1, 0.1, 1.6, true);
  }
}
function damage(o) {
  if (o.touched || grace > 0 || timers[0] || (timers[5] && o.kind !== "bolt"))
    return;
  tone(170, 38, 0.32, 0.08, "triangle");
  impact = 0.15;
  o.touched = true;
  hp--;
  grace = 1.35;
  burst(ship.position, red, 2);
  say("피격　−1");
}
const clamp = (x, n) => Math.max(-n, Math.min(n, x));
function update(dt) {
  if (finale) return victory(dt);
  dust.position.z = (dust.position.z + dt * 8) % 45;
  run += dt;
  fire -= dt;
  grace -= dt;
  dodge -= dt;
  timers = timers.map((v) => Math.max(0, v - dt));
  let slow = timers[2] ? 0.42 : 1,
    d = dt * slow,
    lv = infinite ? Math.min(15, Math.floor(run / 12)) : level,
    speed = 12 + lv * 0.65;
  let step = dt * (12 + save.mods[2] + (save.craft === 4 ? 3 : 0));
  tx +=
    step *
    ((keys.KeyD || keys.ArrowRight || 0) - (keys.KeyA || keys.ArrowLeft || 0));
  ty +=
    step *
    ((keys.KeyW || keys.ArrowUp || 0) - (keys.KeyS || keys.ArrowDown || 0));
  let p = ship.position;
  if ([3, 7, 8].includes(level) && !timers[5])
    tx += dt * (level === 8 ? -p.x * 0.47 : Math.sin(run * 2) * 3);
  tx = clamp(tx, 7);
  ty = Math.max(
    -height * 0.5 + 2.4 + (reserved * height) / innerHeight,
    -3.1,
    Math.min(4.6, ty),
  );
  ship.rotation.z =
    clamp((p.x - tx) * 0.28, 0.75) +
    (grace > 0 && dodge > 0 ? grace * 6.28 : 0);
  ship.rotation.x = 0.23 + clamp((ty - p.y) * 0.13, 0.4);
  p.x += (tx - p.x) * Math.min(1, dt * 12);
  p.y += (ty - p.y) * Math.min(1, dt * 12);
  bubble.visible = !!(timers[0] || timers[5] || grace > 0);
  bubble.material.color.set(timers[5] ? 0x86ffba : ice);
  if (fire <= 0) {
    autoFire();
    fire = save.craft === 1 ? 0.135 : 0.18;
  }
  if (run >= nextItem) {
    supply();
    nextItem = run + 4.6;
  }
  if (infinite || run < 32) {
    if (run >= nextEnemy) {
      enemy(Math.floor(Math.random() * Math.min(3, 1 + Math.ceil(lv / 2))));
      nextEnemy = run + (3 - lv * 0.095) / slow;
    }
    if (run >= nextPlanet) {
      obstacle(true);
      nextPlanet = run + 10 / slow;
      nextRock = run + 3 / slow;
    }
    if (run >= nextRock && nextPlanet - run > 2) {
      obstacle(false);
      nextRock = run + (3 - lv * 0.08) / slow;
    }
  }
  if (!infinite && level % 3 === 2 && run >= 34 && !boss) enemy(3);
  for (let o of [...objects]) {
    if (o.dead) continue;
    let q = o.p,
      m = o.m;
    o.age += dt;
    switch (o.kind) {
      case "fx":
        animateBurst(o);
        break;
      case "beam": {
        let t = o.target;
        if (t && !t.dead && t.p.z < q.z) {
          let k = Math.min(1, (dt * 64) / (q.z - t.p.z));
          q.x += (t.p.x + o.side * 0.75 - q.x) * k;
          q.y += (t.p.y - q.y) * k;
        } else q.x += o.side * dt * 6;
        q.z -= dt * 64;
        for (let a of objects) {
          if (
            a.dead ||
            o.hits.has(a) ||
            !["enemy", "rock", "planet"].includes(a.kind) ||
            a.p.distanceTo(q) > a.r + 1
          )
            continue;
          o.hits.add(a);
          if (a.kind === "enemy")
            hit(a, (1 + save.mods[0] * 0.24) * (o.pierce ? 2 : 1));
          if (!o.pierce || a.kind === "planet") {
            o.dead = true;
            break;
          }
        }
        o.dead ||= q.z < -76;
        break;
      }
      case "enemy":
        if (!timers[3]) {
          q.z =
            o === boss ? Math.min(-16, q.z + d * 12) : q.z + d * speed * 0.73;
          if (o.type === 1) {
            q.x += clamp(p.x - q.x, 2) * d;
            q.y += clamp(p.y - q.y, 2) * d;
          } else q.x = o.base + Math.sin(o.age * 1.3) * (o === boss ? 5 : 1);
          if (o.flash > 0) {
            o.flash -= dt;
            m.scale.setScalar(o.r * (1 + o.flash));
          } else m.scale.setScalar(o.r);
          m.rotation.z = Math.sin(o.age * 2) * 0.25;
          if (o === boss) {
            q.y = 4.8 + Math.sin(o.age * 1.1) * 0.65;
            o.rotor.rotation.z += d * (o.hp > o.total / 2 ? 0.35 : -0.74);
            if (q.z > -31) {
              o.cool -= d;
              if (o.cool < 0.76 && !o.lock) {
                o.lock = p.clone();
                tone(330, 660, 0.21);
              }
              if (o.cool <= 0) barrage(o);
            }
          } else {
            o.cool -= d;
            if (o.cool <= 0 && q.z < -7 && q.z > -42) {
              shot(o, 0);
              o.cool = 2.3;
            }
          }
        }
        break;
      case "bolt":
        if (!timers[3]) {
          q.z += d * 16;
          q.x += d * o.vx;
          q.y += d * o.vy;
        }
        break;
      default:
        q.z += d * speed;
        if (o.kind !== "planet") m.rotation.y += d * 1.5;
        else m.children[0].rotation.y += d * 0.22;
        if (o.label) {
          let v = q.clone().project(cam);
          o.label.style.left = (1 + v.x) * 50 + "%";
          o.label.style.top = (1 - v.y) * 50 - 6 + "%";
        }
    }
    if (!["fx", "beam"].includes(o.kind) && q.distanceTo(p) < o.r + 0.47) {
      if (o.kind === "item") collect(o.item);
      else damage(o);
      if (o.kind !== "planet") o.dead = true;
    }
    if (q.z > 3) o.dead = true;
  }
  objects = objects.filter((o) => {
    if (o.dead) {
      scene.remove(o.m);
      o.label?.remove();
    }
    return !o.dead;
  });
  if (hp <= 0) return finish(false);
  if (boss?.dead) {
    finale = 0.001;
    $("boss").hidden = $("mark").hidden = true;
    $("info").textContent = bosses[boss.rank] + " 격파";
    $("status").textContent = names[level] + "　" + score;
    return;
  }
  if (!infinite && level % 3 !== 2 && run >= 40) return finish(true);
  if (infinite && Math.floor(run) > Math.floor(run - dt)) score += 10;
  let danger = objects.find(
    (o) =>
      o.kind === "planet" &&
      o.p.z < 0 &&
      o.p.z > -34 &&
      Math.hypot(o.p.x - p.x, o.p.y - p.y) < o.r + 0.47,
  );
  $("mark").hidden = !boss?.lock;
  if (boss?.lock) {
    const v = boss.lock.clone().project(cam);
    $("mark").style.left = (1 + v.x) * 50 + "%";
    $("mark").style.top = (1 - v.y) * 50 + "%";
  }
  $("boss").hidden = !boss;
  if (boss) {
    $("boss").textContent =
      bosses[boss.rank] + (boss.hp <= boss.total / 2 ? "　Ⅱ" : "　Ⅰ");
    $("boss").style.setProperty("--life", (100 * boss.hp) / boss.total + "%");
  }
  let stat =
    "♥ " +
    hp +
    "/" +
    maxHP() +
    "　 " +
    (infinite
      ? "∞ " + Math.floor(run) + "s"
      : names[level] +
        " " +
        (boss
          ? "모선 " + Math.ceil((100 * Math.max(0, boss.hp)) / boss.total) + "%"
          : Math.floor((run / (level % 3 === 2 ? 34 : 40)) * 100) + "%")) +
    "　 " +
    score;
  $("status").textContent = stat;
  $("energy").style.width = energy + "%";
  $("health").style.width = (100 * hp) / maxHP() + "%";
  $("info").textContent = danger
    ? danger.p.x > 0
      ? "◀ 왼쪽으로 회피"
      : "오른쪽으로 회피 ▶"
    : boss?.lock
      ? "조준 고정 · 이동하세요"
      : until > run
        ? notice
        : timers
            .map((v, i) => (v ? items[i] + " " + Math.ceil(v) + "s" : ""))
            .filter(Boolean)
            .join("　") || (run < 3 ? controls : "");
  buttons.forEach((b, i) => {
    let label =
      i < 2
        ? i + 1 + " " + (items[slots[i]] || "빈 칸")
        : i === 2
          ? "회피 " + (dodge > 0 ? Math.ceil(dodge) : "")
          : "초신성 " + Math.floor(energy) + "%";
    if (b.textContent !== label) b.textContent = label;
    b.disabled = i < 2 ? slots[i] == null : i === 2 ? dodge > 0 : energy < 100;
  });
}
home();
let previous = performance.now(),
  lastRender = previous;
function loop(now) {
  let dt = Math.min(0.1, (now - previous) / 1000);
  previous = now;
  clock += dt;
  if (mode === "play" && quality === 1) {
    slowFrames = Math.max(0, slowFrames + (dt > 0.037 ? 1 : -1));
    if (slowFrames > 45) {
      quality = 0.73;
      resize();
    }
  }
  if (mode === "home") {
    let portrait = innerHeight > innerWidth;
    ship.position.set(
      portrait ? 0 : width * 0.224,
      (portrait ? height * 0.245 : 0) + Math.sin(clock * 1.3) * 0.24,
      0,
    );
    ship.scale.setScalar(
      portrait ? Math.min(4.4, height * 0.105) : Math.min(width * 0.122, 3.1),
    );
    if (!portrait && menu.querySelector(".grid")) {
      ship.position.x = width * 0.27;
      ship.scale.multiplyScalar(0.74);
    }
    ship.rotation.set(0.46, -0.98 + Math.sin(clock * 0.45) * 0.16, -0.34);
  }
  if (mode === "play") {
    while (dt > 0 && mode === "play") {
      update(Math.min(dt, 1 / 60));
      dt -= 1 / 60;
    }
  }
  if (mode === "play" || mode === "home") dust.rotation.y = clock * 0.014;
  jets.forEach((a) => a.scale.setScalar(1 + 0.09 * Math.sin(clock * 29)));
  music();
  impact = Math.max(0, impact - (0.65 * (now - lastRender)) / 1000);
  lastRender = now;
  if (mode === "play" && !reduceMotion.matches) {
    cam.position.x = impact * Math.sin(clock * 105);
    cam.rotation.z = impact * 0.024 * Math.cos(clock * 97);
  }
  renderer.render(scene, cam);
  cam.position.x = cam.rotation.z = 0;
  cam.updateMatrixWorld();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

let audio;
function tone(freq, end, duration, volume = 0.04, type = "sine") {
  if (save.muted || !audio || audio.state !== "running") return;
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    now = audio.currentTime;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(end, now + duration);
  osc.type = type;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(now + duration);
}
