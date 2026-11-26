// The page's 3D board and everything you can do with it. The positions come from data.js, which
// scripts/site.mjs makes from the game itself (board units: a tile is 200 across, 2.22 units a mm).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const D = window.CATAN;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const span = (p, a, b) => clamp((p - a) / (b - a));
const TH = 7; // cardboard 3 mm thick
const UP = 1600; // how high things wait before they drop in
const RES = ['wood', 'brick', 'wool', 'grain', 'ore'];
const NAME = { wood: 'wood', brick: 'brick', wool: 'sheep', grain: 'grain', ore: 'ore' };
const TERRAIN = { forest: 'forest', hills: 'hills', pasture: 'pasture', fields: 'fields', mountains: 'mountains', desert: 'desert' };
const COLOURS = { orange: 0xee8f3f, blue: 0x3f86c8, white: 0xefe9dc, red: 0xc8443a };
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- the renderer, light from the right
const canvas = $('#stage');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: params.has('shot') }); }
catch (e) { $('#fallback').hidden = false; throw e; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
// no tone mapping: the printed colours stay as printed (tuning: ?glow=&key=&fill= on the URL)
const tune = (k, v) => (params.has(k) ? +params.get(k) : v);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 20, 12000);
// a photo studio: soft reflections from a room, a big soft key light from the upper right (the art's
// light), a faint cool fill, and a dark table lit in a pool that fades out into the backdrop
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1c22, tune('fill', 0.5)));
const key = new THREE.SpotLight(0xfff6ea, tune('key', 1.9), 0, 0.62, 0.85, 0);
key.position.set(1500, 2600, 700);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 1200; key.shadow.camera.far = 5200;
key.shadow.radius = 10; key.shadow.blurSamples = 20;
key.shadow.bias = -0.0006;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0xbcd2ff, 0.55);
rim.position.set(-1400, 900, -1600);
scene.add(rim);
// the table: invisible, only the board's soft shadow falls on the backdrop
const table = new THREE.Mesh(new THREE.CircleGeometry(4200, 96), new THREE.ShadowMaterial({ color: 0x1c3442, opacity: 0.38 }));
table.rotation.x = -Math.PI / 2;
table.position.y = -0.5;
table.receiveShadow = true;
scene.add(table);

const loader = new THREE.TextureLoader();
let pending = 0;
const tex = (name) => {
  pending++;
  const t = loader.load(`assets/${name}.webp`, () => { pending--; if (shotAt) step(performance.now()); }, undefined, () => { pending--; });
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
};
const EDGE = new THREE.MeshStandardMaterial({ color: 0xcdbf9f, roughness: 0.92, envMapIntensity: 0.4 });
const TOKEN_EDGE = new THREE.MeshStandardMaterial({ color: 0xe8d6a8, roughness: 0.9, envMapIntensity: 0.4 });
// the printed faces: matte laminated card, lit by the studio
// partly self-lit (emissive from the same picture), so the colours hold under any light; the studio
// light adds the pool, the falloff and the shadows on top
const GLOW = new THREE.Color().setRGB(tune('glow', 0.5), tune('glow', 0.5), tune('glow', 0.5), THREE.LinearSRGBColorSpace);
const printed = (map) => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: GLOW, roughness: 0.7, metalness: 0, envMapIntensity: 0.35 });

/** A flat cardboard piece: outline in board units (y down), its picture on top, its cut edge showing. */
function slab(outline, view, texName) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, -y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: TH, bevelEnabled: false, curveSegments: 1 });
  geo.rotateX(-Math.PI / 2);
  const t = tex(texName), [x0, y0, w, h] = view;
  t.repeat.set(1 / w, 1 / h);
  t.offset.set(-x0 / w, 1 + y0 / h);
  const m = new THREE.Mesh(geo, [printed(t), EDGE]);
  m.receiveShadow = true;
  m.castShadow = true;
  return m;
}
/** A round token: its picture on top (the image has a 1-unit margin round the token). */
function disc(texName, r, h = TH * 0.6) {
  const g = new THREE.Group();
  const side = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48), TOKEN_EDGE);
  side.position.y = h / 2;
  side.castShadow = true;
  const topGeo = new THREE.CircleGeometry(r, 48);
  topGeo.rotateX(-Math.PI / 2);
  const t = tex(texName), k = r / (r + 1);
  t.repeat.set(k, k);
  t.offset.set((1 - k) / 2, (1 - k) / 2);
  const top = new THREE.Mesh(topGeo, printed(t));
  top.receiveShadow = true;
  top.position.y = h + 0.05;
  g.add(side, top);
  return g;
}
const hexPts = (r) => Array.from({ length: 6 }, (_, i) => [r * Math.cos((Math.PI / 3) * i), r * Math.sin((Math.PI / 3) * i)]);
const TILE_VIEW = [-D.R, (-D.R * Math.sqrt(3)) / 2, 2 * D.R, D.R * Math.sqrt(3)];

// the players' wooden pieces: prisms with their front face to us, lit from the right
const wood = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, envMapIntensity: 0.6 });
function prism(front, depth, colour) {
  const shape = new THREE.Shape(front.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(geo, wood(colour));
  m.castShadow = true;
  return m;
}
const settlementMesh = (c) => prism([[-12, 0], [12, 0], [12, 17], [0, 28], [-12, 17]], 24, c);
const cityMesh = (c) => prism([[-22, 0], [22, 0], [22, 15], [1, 15], [1, 25], [-10.5, 36], [-22, 25]], 22, c);
function roadMesh(a, b, c) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(62, 9, 9), wood(c));
  m.castShadow = true;
  m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  return m;
}
function robberMesh() {
  const prof = [[0, 0], [15, 0], [15, 3], [12, 5], [9, 13], [11, 24], [8, 31], [9, 34], [7, 37]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.35, metalness: 0.1 });
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), mat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(9.5, 32, 16), mat);
  head.position.y = 44;
  body.castShadow = head.castShadow = true;
  g.add(body, head);
  return g;
}

// ---------------------------------------------------------------- the board
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (p, y = 0) => V(p[0], y, p[1]);
const things = []; // every moving part: { obj, home, away, ... }
function add(obj, home, extra = {}) { scene.add(obj); const t = { obj, home: home.clone(), ...extra }; things.push(t); obj.position.copy(home); return t; }

const frame = D.pieces.map((p) => {
  const g = new THREE.Group();
  g.add(slab(p.outline, p.view, p.name));
  g.rotation.y = (-p.rot * Math.PI) / 180;
  const dir = [-Math.sin((p.rot * Math.PI) / 180), Math.cos((p.rot * Math.PI) / 180)];
  return add(g, V(0, 0, 0), { kind: 'frame', k: p.k, dir, ext: D.ext.T[p.k] });
});
const tiles = D.tiles.map((t, i) => {
  const m = slab(hexPts(D.R - 0.4), TILE_VIEW, t.name);
  const e = D.ext.tiles.findIndex((x) => x.tile === i);
  return add(m, at(t.at), { kind: 'tile', i, type: t.type, n: t.n, extAt: D.ext.tiles[e].at });
});
const numbers = D.tiles.map((t, i) => (t.n ? add(disc(`num-${t.n}`, D.numR), at(t.at, TH), { kind: 'num', tile: i, n: t.n }) : null)).filter(Boolean);
const harbours = D.harbours.map((h) => add(disc(`harbour-${h.type}`, D.hatchR, TH + 0.4), at(h.at, 0), { kind: 'harbour', k: h.k }));
const desert = D.tiles.findIndex((t) => t.type === 'desert');
const robber = add(robberMesh(), at(D.tiles[desert].at, TH), { kind: 'robber' });
const players = D.settlements.flatMap((s, i) => [
  add(settlementMesh(COLOURS[s.who]), at(s.at, TH), { kind: 'player', order: i, who: s.who }),
  add(roadMesh(s.road[0], s.road[1], COLOURS[s.who]), at([(s.road[0][0] + s.road[1][0]) / 2, (s.road[0][1] + s.road[1][1]) / 2], TH + 4.5), { kind: 'player', order: i + 0.5, who: s.who }),
]);
// the 5–6 player parts, waiting above the table
const extPieces = D.ext.pieces.map((p) => {
  const g = new THREE.Group();
  g.add(slab(p.outline, p.view, p.name));
  g.rotation.y = (-p.rot * Math.PI) / 180;
  return add(g, V(p.T[0], 0, p.T[1]), { kind: 'extPiece' });
});
const extTiles = D.ext.newTiles.map((t, j) => {
  const pos = D.ext.tiles.findIndex((x) => x.tile === 19 + j);
  return add(slab(hexPts(D.R - 0.4), TILE_VIEW, t.name), at(D.ext.tiles[pos].at), { kind: 'extTile', j });
});
const extNumbers = D.ext.tiles.map((t) => (t.n ? add(disc(`num-${t.n}`, D.numR), at(t.at, TH), { kind: 'extNum' }) : null)).filter(Boolean);
const extHarbours = D.ext.harbours.map((h) => add(disc(`harbour-${h.type}`, D.hatchR, TH + 0.4), at(h.at, 0), { kind: 'extHarbour' }));
const extDesert = D.ext.tiles.find((t) => t.type === 'desert').at;
// what you build on the page (hidden until you build it)
const built = {
  road: add(roadMesh(D.build.road[0], D.build.road[1], COLOURS.orange), at([(D.build.road[0][0] + D.build.road[1][0]) / 2, (D.build.road[0][1] + D.build.road[1][1]) / 2], TH + 4.5), { kind: 'built', on: 0 }),
  settlement: add(settlementMesh(COLOURS.orange), at(D.build.settlement, TH), { kind: 'built', on: 0 }),
  city: add(cityMesh(COLOURS.orange), at(D.build.city, TH), { kind: 'built', on: 0 }),
};
const firstSettlement = players.find((p) => p.who === 'orange' && p.order === 0);
// on your turn, little orange markers bob over your settlements: you are orange
const markers = [...D.settlements.filter((s) => s.who === 'orange').map((s) => s.at), D.build.settlement].map((p, i) => {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: COLOURS.orange, emissive: COLOURS.orange, emissiveIntensity: 0.35, roughness: 0.4 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(17, 34, 32), mat);
  cone.rotation.x = Math.PI; // pointing down at the piece
  cone.castShadow = true;
  g.add(cone);
  g.position.copy(at(p, TH + 100));
  g.visible = false;
  scene.add(g);
  // and a glowing orange ring on the board round the piece
  const rg = new THREE.RingGeometry(26, 33, 48);
  rg.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: COLOURS.orange, transparent: true, opacity: 0.9, depthWrite: false }));
  ring.position.copy(at(p, TH + 0.8));
  ring.visible = false;
  scene.add(ring);
  return { g, ring, i, home: g.position.clone(), built: i === 2 };
});
// the dice: a glowing hexagon round each tile that pays
const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
const glows = D.tiles.map((t) => {
  const g = new THREE.RingGeometry(D.R * 0.8, D.R * 0.97, 6, 1);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, glowMat.clone());
  m.position.copy(at(t.at, TH + 0.6));
  scene.add(m);
  return m;
});

// ---------------------------------------------------------------- where things are for a given moment
// setup: p from 0 (the whole board, as the fly-over left it) through clearing the table to building it up again
const SETUP = { clear: [0, 0.08], frame: [0.1, 0.29], harbours: [0.3, 0.42], tiles: [0.43, 0.62], numbers: [0.63, 0.78], robber: [0.79, 0.84], players: [0.85, 0.98] };
const tileOrder = shuffled(tiles.map((_, i) => i), 7);
const numOrder = shuffled(numbers.map((_, i) => i), 11);
function shuffled(a, seed) { let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); return a.map((v) => [r(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); }
const drop = (home, q, h = UP) => V(home.x, home.y + h * (1 - easeOut(q)) , home.z);

function setupPose(p) {
  const clear = easeOut(span(p, ...SETUP.clear) ** 0.8);
  for (const t of things) {
    const o = t.obj;
    o.visible = true;
    o.scale.setScalar(1);
    if (t.kind === 'frame') {
      const n = 6, [a, b] = SETUP.frame, s = a + ((b - a) / n) * t.k, q = ease(span(p, s, s + ((b - a) / n) * 1.6));
      const away = p < SETUP.frame[0] ? clear : 1 - q;
      o.position.set(t.dir[0] * 1500 * away, 0, t.dir[1] * 1500 * away);
    } else if (t.kind === 'tile') {
      const idx = tileOrder.indexOf(t.i), [a, b] = SETUP.tiles, s = a + ((b - a) * 0.82 * idx) / tiles.length, q = span(p, s, s + (b - a) * 0.2);
      o.position.copy(p < SETUP.tiles[0] ? V(t.home.x, t.home.y + UP * clear, t.home.z) : drop(t.home, q));
      o.visible = p < SETUP.clear[1] + 0.01 || q > 0;
    } else if (t.kind === 'num') {
      const idx = numOrder.indexOf(numbers.indexOf(t)), [a, b] = SETUP.numbers, s = a + ((b - a) * 0.8 * idx) / numbers.length, q = span(p, s, s + (b - a) * 0.2);
      o.position.copy(p < SETUP.numbers[0] ? V(t.home.x, t.home.y + UP * clear, t.home.z) : drop(t.home, q, 500));
      o.visible = p < SETUP.clear[1] + 0.01 || q > 0;
    } else if (t.kind === 'harbour') {
      const i = harbours.indexOf(t), [a, b] = SETUP.harbours;
      if (p < a) { o.position.set(t.home.x, t.home.y + UP * clear, t.home.z); o.visible = clear < 1; continue; }
      // a face-down pile in the middle of the table, mixed round, then each into its ship
      const appear = span(p, a, a + 0.025), mix = span(p, a + 0.025, a + 0.06), go = span(p, a + 0.06 + i * 0.005, b - 0.012 + i * 0.001);
      const ang = i * 2.1 + mix * Math.PI * 2 * (i % 2 ? 1 : -1), rr = 70 * Math.sin(Math.PI * mix);
      const pile = V(Math.cos(ang) * rr, i * 4.5 * (1 - Math.sin(Math.PI * mix)) + 60 * (1 - easeOut(appear)), Math.sin(ang) * rr);
      const e = ease(go);
      o.position.set(lerp(pile.x, t.home.x, e), lerp(pile.y, t.home.y, e) + Math.sin(Math.PI * e) * 90, lerp(pile.z, t.home.z, e));
      o.visible = appear > 0;
    } else if (t.kind === 'robber') {
      const q = span(p, ...SETUP.robber);
      o.position.copy(p < SETUP.robber[0] ? V(t.home.x, t.home.y + UP * clear, t.home.z) : drop(t.home, q, 600));
      o.visible = p < SETUP.clear[1] + 0.01 || q > 0;
    } else if (t.kind === 'player') {
      const [a, b] = SETUP.players, n = D.settlements.length, s = a + ((b - a) * 0.85 * t.order) / n, q = span(p, s, s + (b - a) * 0.12);
      o.position.copy(p < SETUP.players[0] ? V(t.home.x, t.home.y + UP * clear, t.home.z) : drop(t.home, q, 300));
      o.visible = p < SETUP.clear[1] + 0.01 || q > 0;
    } else { o.visible = false; }
  }
}

// the 3–4 → 5–6 player board: m from 0 to 1 (a tween when you press the switch)
function extPose(m) {
  for (const t of things) {
    const o = t.obj;
    if (t.kind === 'frame') o.position.set(t.ext[0] * ease(span(m, 0.05, 0.45)), 0, t.ext[1] * ease(span(m, 0.05, 0.45)));
    else if (t.kind === 'harbour') { const e = ease(span(m, 0.05, 0.45)), T = D.ext.T[t.k]; o.position.set(t.home.x + T[0] * e, t.home.y, t.home.z + T[1] * e); }
    else if (t.kind === 'tile') {
      const q = ease(span(m, 0.12 + (t.i % 7) * 0.02, 0.62 + (t.i % 7) * 0.02));
      o.position.set(lerp(t.home.x, t.extAt[0], q), Math.sin(Math.PI * q) * 140, lerp(t.home.z, t.extAt[1], q));
    } else if (t.kind === 'num' || t.kind === 'player') { const q = span(m, 0, 0.15); o.position.set(t.home.x, t.home.y + UP * easeOut(q), t.home.z); o.visible = q < 1; }
    else if (t.kind === 'extPiece') { const i = extPieces.indexOf(t), q = span(m, 0.4 + i * 0.04, 0.62 + i * 0.04); o.visible = q > 0; o.position.copy(drop(t.home, q, 900)); }
    else if (t.kind === 'extTile') { const q = span(m, 0.6 + t.j * 0.015, 0.78 + t.j * 0.015); o.visible = q > 0; o.position.copy(drop(t.home, q)); }
    else if (t.kind === 'extNum') { const i = extNumbers.indexOf(t), q = span(m, 0.8 + i * 0.005, 0.92 + i * 0.005); o.visible = q > 0; o.position.copy(drop(t.home, q, 500)); }
    else if (t.kind === 'extHarbour') { const i = extHarbours.indexOf(t), q = span(m, 0.85 + i * 0.04, 0.97); o.visible = q > 0; o.position.copy(drop(t.home, q, 500)); }
    else if (t.kind === 'robber') { const q = ease(span(m, 0.7, 0.95)), a = robberAt(); o.position.set(lerp(a.x, extDesert[0], q), lerp(a.y, TH, q) + Math.sin(Math.PI * q) * 160, lerp(a.z, extDesert[1], q)); }
    else if (t.kind === 'built') { o.visible = t.on > 0 && m < 0.15; }
  }
}

// ---------------------------------------------------------------- the camera
const HERO = [
  { pos: V(-620, 95, 470), look: V(-140, 0, 150) },
  { pos: V(-180, 170, 760), look: V(10, 0, 90) },
  { pos: V(560, 260, 540), look: V(30, 0, 10) },
  { pos: V(0, 1780, 1100), look: V(0, 0, 50) },
];
const heroPos = new THREE.CatmullRomCurve3(HERO.map((k) => k.pos), false, 'centripetal');
const VIEW = { table: { pos: V(0, 1780, 1100), look: V(0, 0, 50) }, ext: { pos: V(0, 2350, 1450), look: V(0, 0, 50) }, end: { pos: V(0, 1700, 1200), look: V(0, 0, 0) } };
const cam = { pos: HERO[0].pos.clone(), look: HERO[0].look.clone(), off: [0, 0] };
let W = 1, H = 1;
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- scrolling: which scene, how far through
const scenes = $$('.scene').map((el) => ({ el, id: el.dataset.scene }));
const narrow = window.matchMedia('(max-width: 980px)'); // the layout with the panel at the bottom (style.css)
function where() {
  const y = window.scrollY, mid = y + H * 0.5;
  let cur = scenes[0], p = 0;
  for (const s of scenes) if (s.el.offsetTop <= mid) cur = s;
  const top = cur.el.offsetTop, len = Math.max(1, cur.el.offsetHeight - H);
  p = clamp((y - top) / len);
  return { id: cur.id, p };
}

// ---------------------------------------------------------------- the game on the page
const hand = { ...D.startHand };
let robberTile = desert, rolls = 0, extM = 0, extTarget = 0, points = 2;
const robberAt = () => at(D.tiles[robberTile].at, TH);
const mySettlements = () => D.settlements.filter((s) => s.who === 'orange').map((s, i) => ({ tiles: s.tiles, city: i === 0 && built.city.on > 0 }));
const extraSettlement = () => (built.settlement.on ? [{ tiles: corner(D.build.settlement), city: false }] : []);
function corner(p) { return D.tiles.map((t, i) => [i, Math.hypot(t.at[0] - p[0], t.at[1] - p[1])]).filter(([, d]) => d < D.R * 1.05).map(([i]) => i); }

const handEl = $('#hand');
handEl.innerHTML = RES.map((r) => `<div class="slot" data-res="${r}"><img src="assets/card-${r}.webp" alt="${NAME[r]}" /><b>0</b></div>`).join('');
function showHand(pop = null) {
  for (const r of RES) {
    const s = $(`[data-res="${r}"]`, handEl);
    $('b', s).textContent = hand[r];
    s.classList.toggle('zero', !hand[r]);
    if (pop === r) { s.classList.add('pop'); setTimeout(() => s.classList.remove('pop'), 300); }
  }
  showCosts();
  $('#score').textContent = `${points} points`;
}

const COSTS = [
  { id: 'road', name: 'Road', cost: ['wood', 'brick'] },
  { id: 'settlement', name: 'Settlement', cost: ['wood', 'brick', 'wool', 'grain'], pts: '1 point' },
  { id: 'city', name: 'City', cost: ['grain', 'grain', 'ore', 'ore', 'ore'], pts: '2 points' },
  { id: 'dev', name: 'Development card', cost: ['wool', 'grain', 'ore'] },
];
const costsEl = $('#costs');
function need(cost) { const n = {}; for (const r of cost) n[r] = (n[r] || 0) + 1; return n; }
const affordable = (cost) => Object.entries(need(cost)).every(([r, k]) => hand[r] >= k);
function showCosts() {
  costsEl.innerHTML = COSTS.map((c) => {
    const left = { ...hand };
    const icons = c.cost.map((r) => { const have = left[r] > 0; left[r]--; return `<img class="${have ? 'have' : 'miss'}" src="assets/res-${r}.webp" alt="${NAME[r]}" />`; }).join('');
    const done = c.id !== 'dev' && built[c.id]?.on;
    return `<li data-build="${c.id}" class="${done ? 'done' : affordable(c.cost) ? 'ok' : ''}"><span class="name">${c.name}</span><span class="res">${icons}</span>${c.pts ? `<span class="pts">${c.pts}</span>` : ''}</li>`;
  }).join('');
}
costsEl.addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li || li.classList.contains('done')) return;
  const c = COSTS.find((x) => x.id === li.dataset.build);
  if (c.id === 'settlement' && !built.road.on) return say('A new settlement goes at the end of one of your roads, two corners from any other. Build the road first.', li);
  if (!affordable(c.cost)) {
    const miss = Object.entries(need(c.cost)).filter(([r, k]) => hand[r] < k).map(([r, k]) => `${k - hand[r]} ${NAME[r]}`);
    return say(`Not yet: you need ${miss.join(' and ')} more. Roll again, or trade.`, li);
  }
  for (const r of c.cost) hand[r]--;
  if (c.id === 'dev') { const card = DEV[Math.floor(Math.random() * DEV.length)]; say(`You drew ${card.name}. ${card.note}`); if (card.id === 'vp-castle') points++; }
  else {
    built[c.id].on = performance.now();
    if (c.id === 'city') { firstSettlement.obj.visible = false; points++; say('Your first settlement is a city now: 2 points, and 2 cards each time its tiles roll.'); }
    if (c.id === 'settlement') { points++; say('A new settlement: 1 more point, and more tiles paying you.'); }
    if (c.id === 'road') say('A new road. Five or more in a row, unbroken, and Longest Road is yours: 2 points.');
  }
  showHand();
});
function say(text, shake = null) {
  $('#say').textContent = text;
  if (shake) { shake.classList.remove('no'); void shake.offsetWidth; shake.classList.add('no'); }
}

// the dice
const PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
const face = (el, n) => { el.innerHTML = PIPS[n].map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join(''); };
face($('#d1'), 3); face($('#d2'), 4);
$('#d2').classList.add('red');
let glowUntil = 0, glowing = [];
$('#roll').addEventListener('click', () => {
  const btn = $('#roll');
  btn.disabled = true;
  let a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
  // the first roll pays you something, so the idea is clear straight away
  if (rolls === 0) { const n = D.tiles[mySettlements()[1].tiles.find((i) => D.tiles[i].n)].n; a = Math.max(1, Math.min(6, n - 3)); b = n - a; }
  rolls++;
  const d1 = $('#d1'), d2 = $('#d2');
  [d1, d2].forEach((d) => { d.classList.remove('spin'); void d.offsetWidth; d.classList.add('spin'); });
  let k = 0;
  const flick = setInterval(() => { face(d1, 1 + (k % 6)); face(d2, 1 + ((k * 5) % 6)); k++; }, 70);
  setTimeout(() => { clearInterval(flick); face(d1, a); face(d2, b); result(a + b); btn.disabled = false; }, 620);
});
function result(n) {
  if (n === 7) {
    // the robber goes to the best tile none of yours touches
    const mine = new Set([...mySettlements(), ...extraSettlement()].flatMap((s) => s.tiles));
    const pips = (x) => (x ? 6 - Math.abs(7 - x) : 0);
    const best = D.tiles.map((t, i) => i).filter((i) => i !== robberTile && !mine.has(i) && D.tiles[i].n).sort((x, y) => pips(D.tiles[y].n) - pips(D.tiles[x].n))[0];
    robberFrom = robberAt(); robberTile = best; robberMove = shotAt ? -1e9 : performance.now();
    const res = RES[Math.floor(Math.random() * 5)];
    hand[res]++;
    const total = RES.reduce((s, r) => s + hand[r], 0);
    say(`A 7! Nothing pays. ${total > 7 ? 'You hold more than 7 cards: in a real game you would give half back. ' : ''}You move the robber to the ${TERRAIN[D.tiles[best].type]} and take 1 ${NAME[res]} from a player there.`);
    showHand(res);
    return;
  }
  glowing = D.tiles.map((t, i) => (t.n === n && i !== robberTile ? i : -1)).filter((i) => i >= 0);
  glowUntil = performance.now() + 2200;
  const gains = [];
  for (const s of [...mySettlements(), ...extraSettlement()]) for (const ti of s.tiles) {
    if (D.tiles[ti].n !== n || ti === robberTile) continue;
    const r = D.resource[D.tiles[ti].type];
    if (r) for (let c = 0; c < (s.city ? 2 : 1); c++) gains.push({ r, ti });
  }
  const blocked = D.tiles.some((t, i) => t.n === n && i === robberTile);
  if (!gains.length) say(`${n}: ${glowing.length ? 'those tiles pay the other players, not you.' : 'no tile shows it.'}${blocked ? ' The robber blocks one of them.' : ''}`);
  else {
    const c = {}; gains.forEach((g) => { c[g.r] = (c[g.r] || 0) + 1; });
    say(`${n}! You take ${Object.entries(c).map(([r, k]) => `${k} ${NAME[r]}`).join(' and ')}.${blocked ? ' The robber blocks a tile.' : ''}`);
  }
  gains.forEach((g, i) => setTimeout(() => fly(g.r, g.ti), 250 + i * 180));
}
function fly(r, ti) {
  const p = at(D.tiles[ti].at, TH).project(camera);
  const x = (p.x * 0.5 + 0.5) * W, y = (-p.y * 0.5 + 0.5) * H;
  const slot = $(`[data-res="${r}"] img`, handEl).getBoundingClientRect();
  const img = document.createElement('img');
  img.src = `assets/card-${r}.webp`;
  img.className = 'flycard';
  img.style.left = `${x - 23}px`; img.style.top = `${y - 36}px`;
  document.body.appendChild(img);
  requestAnimationFrame(() => requestAnimationFrame(() => { img.style.transform = `translate(${slot.left - x + 23}px, ${slot.top - y + 36}px) rotate(${Math.random() * 16 - 8}deg)`; }));
  setTimeout(() => { img.remove(); hand[r]++; showHand(r); }, 780);
}
$('#trade').addEventListener('click', () => {
  const most = RES.slice().sort((a, b) => hand[b] - hand[a])[0];
  if (hand[most] < 4) return say('You need 4 of one kind to trade with the bank (fewer at a harbour).', $('#trade'));
  // for whatever the next thing to build is missing most
  const goal = COSTS.find((c) => c.id !== 'dev' && !built[c.id]?.on && !affordable(c.cost)) || COSTS[3];
  const want = Object.entries(need(goal.cost)).sort(([r1, k1], [r2, k2]) => (k2 - hand[r2]) - (k1 - hand[r1]))[0][0];
  hand[most] -= 4; hand[want]++;
  say(`4 ${NAME[most]} to the bank for 1 ${NAME[want]}.`);
  showHand(want);
});
let robberFrom = null, robberMove = 0;

// development cards: a hand you can flip
const DEV = [
  { id: 'knight-1', name: 'a Knight', note: 'Move the robber and take a card. Three knights played make Largest Army.' },
  { id: 'road', name: 'Road Building', note: 'Two roads for free.' },
  { id: 'plenty', name: 'Year of Plenty', note: 'Any two resources from the bank.' },
  { id: 'monopoly', name: 'Monopoly', note: 'Name a resource: everyone else gives you all of theirs.' },
  { id: 'vp-castle', name: 'a Victory Point', note: 'One point, kept hidden until you win.' },
];
const fan = $('#fan');
fan.innerHTML = DEV.map((c, i) => `<div class="card" data-i="${i}" style="--x:${(i - 2) * 62}px; --r:${(i - 2) * 8}deg; --y:${Math.abs(i - 2) * 10}px"><div class="in"><img src="assets/card-${c.id}.webp" alt="${c.name}" /><img class="back" src="assets/card-back-development.webp" alt="" /></div></div>`).join('');
fan.insertAdjacentHTML('afterend', '<p class="fan-note" id="fanNote">Tap a card to turn it over.</p>');
fan.addEventListener('click', (e) => {
  const c = e.target.closest('.card');
  if (!c) return;
  c.classList.toggle('flip');
  const d = DEV[+c.dataset.i];
  $('#fanNote').textContent = c.classList.contains('flip') ? 'The back: development cards stay hidden in your hand.' : `${d.name[0].toUpperCase() + d.name.slice(1)}: ${d.note}`;
});

// the 5–6 player switch
$$('.toggle .btn').forEach((b) => b.addEventListener('click', () => {
  extTarget = b.dataset.players === '6' ? 1 : 0;
  $$('.toggle .btn').forEach((x) => { x.classList.toggle('on', x === b); x.classList.toggle('ghost', x !== b); });
}));

// the signature writes itself when it comes into view
new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && $('#sig').classList.add('drawn')), { threshold: 0.5 }).observe($('#sig'));

// ---------------------------------------------------------------- every frame
let last = performance.now();
function frameLoop(now) { step(now); requestAnimationFrame(frameLoop); }
function step(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const { id, p } = shotAt || where();
  scenes.forEach((s) => s.el.classList.toggle('live', s.id === id));
  document.body.classList.toggle('in-play', id === 'play');
  $$('#setup li').forEach((li) => li.classList.toggle('on', id === 'setup' && p >= +li.dataset.from && p < +li.dataset.to));

  // the board
  extM += clamp(extTarget - extM, -dt * 0.45, dt * 0.45);
  if (Math.abs(extTarget - extM) < 1e-4) extM = extTarget;
  if (id === 'hero') setupPose(0);
  else if (id === 'setup') setupPose(p);
  else { setupPose(1); if (extM > 0) extPose(extM); }
  if (id !== 'setup' && extM === 0) {
    // the robber where the dice sent him, the pieces you built
    const q = robberMove ? ease(clamp((now - robberMove) / 900)) : 1, to = robberAt();
    if (robberFrom && q < 1) robber.obj.position.set(lerp(robberFrom.x, to.x, q), TH + Math.sin(Math.PI * q) * 140, lerp(robberFrom.z, to.z, q));
    else robber.obj.position.copy(to);
    for (const t of Object.values(built)) { t.obj.visible = t.on > 0; if (t.on) t.obj.position.copy(drop(t.home, clamp((now - t.on) / 700), 400)); }
    if (built.city.on) firstSettlement.obj.visible = false;
  }
  if (extM === 0 && id !== 'setup') for (const t of [...extPieces, ...extTiles, ...extNumbers, ...extHarbours]) t.obj.visible = false;
  for (const m of markers) {
    m.g.visible = m.ring.visible = id === 'play' && extM === 0 && (!m.built || built.settlement.on > 0);
    const pulse = 0.5 + 0.5 * Math.sin(now / 420 + m.i);
    m.ring.material.opacity = 0.55 + 0.4 * pulse;
    m.ring.scale.setScalar(1 + 0.12 * pulse);
    m.g.position.y = m.home.y + Math.sin(now / 380 + m.i) * 9;
    m.g.rotation.y = now / 900;
  }
  // the tiles that pay glow, their numbers hop
  const g = clamp((glowUntil - now) / 2200);
  glows.forEach((m, i) => { m.material.opacity = glowing.includes(i) ? Math.sin(Math.PI * Math.min(1, (1 - g) * 3)) * 0.85 * Math.min(1, g * 4) : 0; });
  numbers.forEach((t) => { if (glowing.includes(t.tile) && g > 0) t.obj.position.y = t.home.y + Math.abs(Math.sin((1 - g) * Math.PI * 4)) * 22 * g; });

  // the camera
  // the room the board has: what the scene's panel (and the hand of cards) leaves free, measured, so any
  // window works (full screen, half a screen, a phone): beside the panel, or above it when it sits low
  const panel = id !== 'hero' && id !== 'end';
  let room = [0, 0, W, H];
  const pr = panel ? $(`.scene[data-scene="${id}"] .panel`)?.getBoundingClientRect() : null;
  if (pr && pr.width) {
    if (narrow.matches) room = [0, 0, W, Math.max(H * 0.3, pr.top - 8)];
    else room = [pr.right + 16, 0, W, H];
    if (id === 'play' && room[1] === 0 && room[0] > 0) room[3] = H - 96; // the hand along the bottom
  }
  if (id === 'end') room = [0, 0, W, H * 0.72];
  if (id === 'hero') room = [0, H * 0.34, W, H]; // under the title
  let pos, look;
  if (id === 'hero') {
    const q = ease(p);
    pos = heroPos.getPoint(q);
    const seg = q * (HERO.length - 1), i = Math.min(HERO.length - 2, Math.floor(seg));
    look = HERO[i].look.clone().lerp(HERO[i + 1].look, seg - i);
    const sway = (1 - q) * 30;
    pos.x += Math.sin(now / 2600) * sway; pos.y += Math.sin(now / 3300) * sway * 0.4;
  } else {
    const v = extM > 0.02 ? VIEW.ext : id === 'end' ? VIEW.end : VIEW.table;
    pos = v.pos.clone(); look = v.look.clone();
    if (id === 'end') { const a = now / 9000; pos.set(Math.sin(a) * 1400, 1750, Math.cos(a) * 1400); }
  }
  // far enough back that the whole board fits the room it has, whatever the window: beside the panel
  // (the right 56%) on wide screens, above it (the top 48%) on narrow ones, with a margin all round
  if (id !== 'hero') {
    const board = extM > 0.02 ? 1560 : 1160, tan = Math.tan((camera.fov * Math.PI) / 360), aspect = W / H;
    const fw = ((room[2] - room[0]) / W) * 0.9, fh = ((room[3] - room[1]) / H) * 0.88;
    const needH = Math.max((board * 0.9) / fh, board / (fw * aspect)); // the view's height at the board
    pos.sub(look).setLength(needH / (2 * tan)).add(look);
  }
  const k = shotAt ? 1 : 1 - Math.pow(0.002, dt);
  cam.pos.lerp(pos, k); cam.look.lerp(look, k);
  // the board centred in its room
  const off = [W / 2 - (room[0] + room[2]) / 2, H / 2 - (room[1] + room[3]) / 2];
  if (id === 'play') handEl.style.left = room[0] > 0 ? `${(room[0] + room[2]) / 2}px` : '50%';
  cam.off[0] = lerp(cam.off[0], off[0], k); cam.off[1] = lerp(cam.off[1], off[1], k);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
  camera.setViewOffset(W, H, cam.off[0], cam.off[1], W, H);
  renderer.render(scene, camera);
  if (shotAt) document.body.dataset.debug = `robber ${robberTile} at ${robber.obj.position.x.toFixed(0)},${robber.obj.position.z.toFixed(0)}`;
}

// ?shot=scene:progress (for screenshots of a given moment)
let shotAt = null;
if (params.has('shot')) {
  const [sid, sp] = params.get('shot').split(':');
  shotAt = { id: sid, p: +sp || 0 };
  document.body.classList.add('shot');
  $('#sig').classList.add('drawn'); // the chosen scene's frame pinned in place (headless browsers do not repaint fixed layers after scrolling)
  if (params.has('players')) extTarget = extM = 1;
  if (params.has('roll')) result(+params.get('roll'));
}
showHand();
requestAnimationFrame(frameLoop);
