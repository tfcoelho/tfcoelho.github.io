import * as T from 'three';
import { $, FACES, NAMES, ALT, HEAD, me, setMe, image, clock, wait, calm, ask, ransom } from '../comum.js';
import { folhas, rnd, pick, canvas, tex, mat, card, sheet, plain, band, person, dance } from './papel.js';

/* relógio próprio: se o telemóvel engasga, a animação espera em vez de saltar */
const touch = matchMedia('(pointer:coarse)').matches; let clk = 0; const now = () => clk, cv = $('#c'), V = (x, y, z) => new T.Vector3(x, y, z);
let gl; try { gl = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('#act').textContent = 'Este navegador não consegue mostrar esta versão em 3D.'; throw e; }
gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
let suja = true, dens = touch ? 1.75 : 2, lento = 0; const scene = new T.Scene(); scene.background = new T.Color('#92c7ea'); const cam = new T.PerspectiveCamera(35, 1, .5, 220);
$('#ti').append(ransom('2027', 8));
const [heads, alts, bodies, torre, ponte, padrao, tramI, nataI, cristo] = await Promise.all([Promise.all(FACES.map(f => image(`../gente/${f}-r.webp`))), Promise.all(FACES.map(f => ALT[f] ? image(`../gente/${ALT[f]}-r.webp`) : null)), Promise.all([0, ...FACES].map(f => image(`../gente/${f}-b.webp`))), ...['torre.webp', 'ponte.webp', 'padrao.webp', 'tram.webp', 'nata.webp', 'cristo.webp'].map(f => image('../lisboa/' + f)), Promise.race([Promise.all(['Anton', '"Abril Fatface"', '"Archivo Black"'].map(f => document.fonts.load('40px ' + f))), wait(2)])]);

/* ---------- animações ---------- */
const tws = new Set(), ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const tw = (d, f, e = ease) => new Promise(r => tws.add({ s: now(), d: calm ? .01 : d, f, e, r }));

/* ---------- paleta de Belém: poucas cores, sempre as mesmas ---------- */
const C = { rosa: '#f4a3bf', rosa2: '#f8b9ce', creme: '#fbeed3', manteiga: '#f8dca0', azul: '#c9e0f0', blush: '#f9d5dc', telha: '#e08d6c', telha2: '#d47c5b', relva: '#b4d4a0', relva2: '#a6c992', folha: '#8dba85', branco: '#fffaf0', tinta: '#14161a' };
/* ---------- céu: cinco faixas grandes que deslizam do dia para a noite, como cenários de teatro ---------- */
const BW = 236, sky = [], LV = [[60, 16], [31, -1], [23.500, -2], [16, -3], [9.500, -4]];
const DAY = [['#74b3e0', '#8dc3e8'], ['#92c7ea', '#a6d2ee'], ['#afd8f0', '#c0e1f4'], ['#cde8f6', '#dbeff8'], ['#fde3e6', '#ffeef0']], NIGHT = [['#1b2150', '#232a60'], ['#262e6b', '#2d3676'], ['#363c80', '#40458c'], ['#574c96', '#6456a0'], ['#a567a5', '#c57bae']];
const stars = (x, w, h) => { for (let i = 0; i < 46; i++) { const s = rnd(4, 11), X = rnd(0, w), Y = rnd(.06, .92) * h; x.fillStyle = i % 4 ? '#fff6dc' : '#ffc4d6'; x.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, r = k % 2 ? s * .42 : s; x.lineTo(X + Math.sin(a) * r, Y - Math.cos(a) * r); } x.fill(); } };
LV.forEach(([top], i) => { const H = i ? 34 : 66, y = top - H / 2; [DAY[i], NIGHT[i]].forEach((c, n) => { const m = new T.Mesh(new T.PlaneGeometry(BW + .4, H), new T.MeshBasicMaterial({ map: tex(i ? band(2048, 420, c[0], c[1], 17, i * 2.1 + n, n && i < 3 ? stars : null) : plain(2048, 760, c[0], c[1], n ? stars : null)), alphaTest: .5 })); m.position.set(12 + n * BW, y, -48 + i * 1.1); m.userData = { n, y }; sky.push({ m, i, n, x: m.position.x, y }); scene.add(m); }); });

/* ---------- luz ---------- */
const hemi = new T.HemisphereLight('#ffffff', '#ffe3ee', 2.1), sun = new T.DirectionalLight('#fff2dc', 1.9); sun.position.set(6, 26, 26); sun.castShadow = true; sun.shadow.mapSize.setScalar(touch ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -14, near: 1, far: 80 }); sun.shadow.bias = -.002; sun.shadow.normalBias = .03; sun.shadow.radius = 4; scene.add(hemi, sun, sun.target);
const cD = [new T.Color('#ffffff'), new T.Color('#fff2dc')], cN = [new T.Color('#93a0ea'), new T.Color('#b8c0ff')];
let night = 0, sala = false; const lamps = [];
const sunCard = card(nataI, 5.6, .25); sunCard.children.forEach(m => m.geometry = m.geometry.clone().translate(0, -sunCard.userData.h / 2, 0)); scene.add(sunCard);
const moon = new T.Mesh(new T.PlaneGeometry(5, 5), new T.MeshBasicMaterial({ map: tex((() => { const [c, x] = canvas(300, 300); x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, r = 142 + rnd(-4, 4); x.lineTo(150 + Math.cos(a) * r, 150 + Math.sin(a) * r); } x.fill(); x.save(); x.beginPath(); x.arc(150, 150, 130, 0, 7); x.clip(); x.fillStyle = '#fff1c9'; x.fillRect(0, 0, 300, 300); x.fillStyle = '#f6dfa3'; for (const [a, b, r] of [[105, 110, 30], [190, 170, 42], [120, 205, 20], [205, 85, 16]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); } x.restore(); return c; })()), alphaTest: .5 })); moon.visible = false; scene.add(moon);
function setNight(n) {
  night = n; moon.visible = n > .3; sunCard.visible = n < .75; hemi.intensity = 2.1 - 1.15 * n; sun.intensity = 1.9 - 1.25 * n; hemi.color.lerpColors(cD[0], cN[0], n); sun.color.lerpColors(cD[1], cN[1], n);
  for (const s of sky) { const k = Math.max(0, Math.min(1, (n - (4 - s.i) * .13) / .46)), e = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2; s.m.position.x = s.x - Math.round(e * BW * 2) / 2; }
  for (const l of lamps) l(n);
  if (sala) { hemi.intensity = 2.15; sun.intensity = 1.5; hemi.color.set('#fffaf2'); sun.color.set('#fff0d6'); }
}

/* ---------- chão, rio e cidade ---------- */
const ground = (c, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mat(tex(c))); m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
ground(plain(1024, 1024, C.relva, C.relva, (x, w, h) => { x.fillStyle = C.relva2; for (let i = 0; i < 12; i += 2) x.fillRect(0, i * h / 12, w, h / 12); }), 60, 50, -4, 0, 13);
const stones = (() => { const [c, x] = canvas(1024, 512); x.fillStyle = '#f7f1e6'; x.fillRect(0, 0, 1024, 512); x.fillStyle = '#8f8ba3'; for (let j = -1; j < 9; j++) { x.beginPath(); for (let i = 0; i <= 64; i++) x.lineTo(i * 16, j * 64 + Math.sin(i / 64 * Math.PI * 8) * 15 + rnd(-1.5, 1.5)); for (let i = 64; i >= 0; i--) x.lineTo(i * 16, j * 64 + 27 + Math.sin(i / 64 * Math.PI * 8) * 15 + rnd(-1.5, 1.5)); x.fill(); } return c; })();
ground(stones, 62, 34, 41, .04, 14.500);
ground(plain(512, 64, '#ddd3de'), 130, 4.4, 14, .03, -8.6);
for (const z of [-9.4, -7.9]) { const r = new T.Mesh(new T.BoxGeometry(130, .06, .12), new T.MeshLambertMaterial({ color: '#6d6877' })); r.position.set(14, .08, z); scene.add(r); }
const waves = []; ['#b9e2e6', '#a3d7de', '#8dcbd5', '#79bfcc'].reverse().forEach((c, i) => { const m = sheet(band(2048, 90, c, c, 11, i * 1.9), 130, 5.7, { side: T.FrontSide }); m.position.set(14, .1 + i * .42, -14 - i * 4); m.castShadow = false; waves.push(m); scene.add(m); });
const put = (img, w, x, y, z, d) => { const g = card(img, w, d); g.position.set(x, y, z); scene.add(g); return g; };
const gT = put(torre, 13, -10.500, -.4, -12.3, .6), gP = put(padrao, 5.6, 10.500, -.1, -12, .5), gB = put(ponte, 54, 3, -1.500, -33, .3), gC = put(cristo, 4.2, 20, .6, -31, .4), tram = put(tramI, 8.6, 0, .05, -8.2, 1.1);
/* monumentos iluminados à noite, como na vida real */
for (const g of [gB]) { const F = g.userData.front; g.traverse(o => { if (o.isMesh && o !== F) o.visible = false; }); F.material.transparent = true; F.material.alphaTest = .04; F.material.needsUpdate = true; F.castShadow = false; }
lamps.push(n => { for (const [g, k] of [[gT, .75], [gP, .6], [gB, .35], [gC, .7], [tram, .5]]) g.userData.front.material.emissiveIntensity = Math.max(0, n - .3) * k; });
/* prédios de cartão, forrados a papel */
function building(x, z, w, h, d, pal, o = {}) {
  const c = plain(Math.round(w * 64), Math.round(h * 64), pal), y = c.getContext('2d'), [e, q] = canvas(c.width, c.height); q.fillStyle = '#000'; q.fillRect(0, 0, e.width, e.height);
  if (!o.bare) { const nx = Math.max(2, Math.round(w / 2)), ny = Math.max(2, Math.round(h / 2.7)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const W = 54, H = 82, X = (i + .5) / nx * c.width - W / 2, Y = (j + .5) / ny * c.height - H / 2; y.fillStyle = '#fff'; y.fillRect(X - 6, Y - 6, W + 12, H + 12); y.fillStyle = '#8fa9c9'; y.fillRect(X, Y, W, H); y.fillStyle = '#ffffff50'; y.beginPath(); y.moveTo(X, Y + H * .6); y.lineTo(X + W, Y); y.lineTo(X + W, Y + 24); y.lineTo(X, Y + H * .9); y.fill(); y.fillStyle = '#fff'; y.fillRect(X + W / 2 - 2, Y, 4, H); if (Math.random() < .6) { q.fillStyle = pick(['#ffd77a', '#ffbe6b', '#ffe9b0']); q.fillRect(X, Y, W, H); } } }
  const em = tex(e), m = new T.MeshLambertMaterial({ map: tex(c), emissive: '#ffffff', emissiveMap: em, emissiveIntensity: 0 }), side = new T.MeshLambertMaterial({ map: tex(plain(256, 512, pal)) }); lamps.push(n => m.emissiveIntensity = Math.max(0, n - .35) * 1.4);
  const b = new T.Mesh(new T.BoxGeometry(w, h, d), [side, side, side, side, m, side]); b.position.set(x, h / 2, z - d / 2); b.castShadow = b.receiveShadow = true; scene.add(b);
  const rt = new T.MeshLambertMaterial({ map: tex(plain(512, 256, C.telha, C.telha, (x, w, h) => { x.fillStyle = C.telha2; for (let i = 0; i < 7; i++) x.fillRect(0, i * h / 7, w, 7); })), side: T.DoubleSide }), r = o.roof || 1.8, g = new T.BufferGeometry(), a = w / 2 + .35, k = w / 2 - Math.min(1.6, w * .22), f = .45, u = d + .35;
  g.setAttribute('position', new T.Float32BufferAttribute([-a, 0, f, a, 0, f, k, r, -d / 2, -k, r, -d / 2, a, 0, f, a, 0, -u, k, r, -d / 2, -a, 0, -u, -a, 0, f, -k, r, -d / 2], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, .8, 1, .2, 1, 0, 0, 1, 0, .5, 1, 0, 0, 1, 0, .5, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 8, 9]); g.computeVertexNormals(); const R = new T.Mesh(g, rt); R.position.set(x, h, z); R.castShadow = true; scene.add(R); return b;
}
const HX = 36, HW = 9.2, NR = Math.max(4, Math.ceil((FACES.length + 2) / 3)), HH = 3.35 * NR + .75;
building(HX - 9.1, -.3, 8, 7.4, 6, C.creme); building(HX - 17, -.8, 7.2, 9, 6, C.azul); building(HX + 9, -.3, 7.800, 8.4, 6, C.manteiga); building(HX + 16.900, -.6, 7.4, 6.8, 6, C.blush); building(HX + 24.500, -.6, 7, 9, 6, C.creme);
building(HX, 0, HW, HH, 6.500, C.rosa, { bare: 1, roof: 2.4 });
/* árvores e sebes */
function tree(x, z, s) { const g = new T.Group(), t = new T.Mesh(new T.CylinderGeometry(.13, .19, 2.4, 6), new T.MeshLambertMaterial({ color: '#c49a7a' })); t.position.y = 1.2; t.castShadow = true; g.add(t); [[0, 3.5, 0, 1.45, C.folha], [-.75, 2.9, .3, 1, '#9cc793'], [.8, 3, .35, .95, '#a9d09e']].forEach(([X, y, Z, r, c]) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, .14, 40).rotateX(Math.PI / 2), new T.MeshLambertMaterial({ color: c })); m.position.set(X, y, Z); m.castShadow = true; g.add(m); }); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g); return g; }
const trees = [tree(-15, -3.5, 1.15), tree(-19, 1, 1.3), tree(13.500, -4, 1.1), tree(17, 0, 1.3), tree(HX - 6.400, 3.4, .85), tree(HX + 6.600, 3.6, .85)];
/* balões de papel: acendem à noite */
const bulbs = []; function string(a, b, n, sag) { const cs = ['#ffe39a', '#ff9cc0', '#fff', '#a9dde0']; for (let i = 0; i <= n; i++) { const t = i / n, m = new T.Mesh(new T.CircleGeometry(.23, 9), new T.MeshLambertMaterial({ color: cs[i % 4], emissive: cs[i % 4], emissiveIntensity: 0, side: T.DoubleSide })); m.position.lerpVectors(a, b, t); m.position.y -= Math.sin(t * Math.PI) * sag; scene.add(m); bulbs.push(m); } const c = new T.QuadraticBezierCurve3(a.clone().setY(a.y + .2), a.clone().lerp(b, .5).setY((a.y + b.y) / 2 + .2 - sag * 2), b.clone().setY(b.y + .2)); scene.add(new T.Line(new T.BufferGeometry().setFromPoints(c.getPoints(24)), new T.LineBasicMaterial({ color: '#6d6877' }))); }
string(V(-15, 5.2, -3), V(0, 5.6, -4), 15, 1.3); string(V(0, 5.6, -4), V(13.500, 5.2, -3.6), 14, 1.3);
{ const p = new T.Mesh(new T.CylinderGeometry(.1, .13, 5.8, 5), new T.MeshLambertMaterial({ color: '#b98a68' })); p.position.set(0, 2.9, -4); scene.add(p); }
lamps.push(n => bulbs.forEach(b => b.material.emissiveIntensity = Math.max(0, n - .3) * 1.2));
const gl1 = new T.PointLight('#ffcf8a', 0, 26, 1.1), gl2 = new T.PointLight('#ffcf8a', 0, 24, 1.1); gl1.position.set(0, 5, 6); gl2.position.set(HX, 6, 8); scene.add(gl1, gl2); lamps.push(n => { gl1.intensity = Math.max(0, n - .3) * 26; gl2.intensity = Math.max(0, n - .3) * 26; });
/* nuvens penduradas */
const clouds = []; for (let i = 0; i < 6; i++) { const [c, x] = canvas(420, 220); x.fillStyle = '#fff'; x.beginPath(); for (const [a, b, r] of [[90, 140, 60], [165, 95, 78], [260, 105, 72], [330, 145, 56], [210, 150, 66]]) { x.moveTo(a + r, b); x.arc(a, b, r, 0, 7); } x.fill(); const m = sheet(c, 6.2, 3.250); m.castShadow = false; m.position.set(-26 + i * 16, 14.5 + (i * 7 % 5) * 1.3, -30 + (i % 3) * 4); clouds.push(m); scene.add(m); }

/* ---------- a casa: portadas, janelas e porta ---------- */
for (let r = 1; r < NR; r++) bx0(HW + .1, .16, .22, HX, .38 + r * 3.35 - .02, .05); bx0(HW + .5, .34, .5, HX, HH - .1, .1);
function bx0(w, h, d, x, y, z) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: '#fffaf0' })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); }
const wins = [], targets = [], shutT = tex((() => { const [c, x] = canvas(80, 200); x.fillStyle = '#fff'; x.fillRect(0, 0, 80, 200); x.fillStyle = '#86b79f'; x.fillRect(0, 0, 80, 200); x.fillStyle = '#74a78e'; for (let l = 0; l < 9; l++) x.fillRect(12, 16 + l * 20, 56, 9); x.strokeStyle = '#fff'; x.lineWidth = 9; x.strokeRect(0, 0, 80, 200); return c; })());
const COL = [-2.85, 0, 2.85], ORDER = []; for (let r = 1; r < NR; r++) ORDER.push([1, r], [0, r], [2, r]); ORDER.push([0, 0], [2, 0]);
const bx = (w, h, d, c, x, y, z, p = scene) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
for (const [c, r] of ORDER) {
  const g = new T.Group(); g.position.set(HX + COL[c], 2.05 + r * 3.35, .02); scene.add(g); bx(2, 2.6, .1, '#fffaf0', 0, 0, 0, g); bx(2.2, .16, .4, '#fffaf0', 0, -1.35, .14, g);
  const gm = new T.MeshLambertMaterial({ color: '#53648c', emissive: '#ffcb6b', emissiveIntensity: 0 }), p = new T.Mesh(new T.PlaneGeometry(1.7, 2.3), gm); p.position.z = .06; g.add(p);
  const lv = [-1, 1].map(q => { const h = new T.Group(); h.position.set(q * .86, 0, .1); const m = new T.Mesh(new T.PlaneGeometry(.86, 2.32), mat(shutT, { alphaTest: 0 })); m.position.x = -q * .43; m.castShadow = true; h.add(m); g.add(h); return h; });
  const w = { g, gm, lv, k: 0, hd: null, ph: Math.random() * 9 }; wins.push(w); const hit = new T.Mesh(new T.PlaneGeometry(2.3, 2.8), new T.MeshBasicMaterial({ visible: false })); hit.position.set(HX + COL[c], 2.05 + r * 3.35, .9); hit.userData = w; scene.add(hit); targets.push(hit);
}
bx(2.3, 3.2, .12, '#fffaf0', HX, 1.6, .02); const inside = new T.Mesh(new T.PlaneGeometry(1.8, 2.8), new T.MeshBasicMaterial({ color: '#ffd886' })); inside.position.set(HX, 1.4, .09); scene.add(inside);
const doorT = (() => { const [c, x] = canvas(140, 300); x.fillStyle = '#e4574a'; x.fillRect(0, 0, 140, 300); x.fillStyle = '#d34a3e'; x.fillRect(26, 34, 88, 96); x.fillRect(26, 160, 88, 106); x.strokeStyle = '#fff'; x.lineWidth = 7; x.strokeRect(0, 0, 140, 300); return tex(c); })(), dl = [-1, 1].map(q => { const h = new T.Group(); h.position.set(HX + q * .91, 1.42, .13); const m = new T.Mesh(new T.PlaneGeometry(.91, 2.82), mat(doorT)); m.position.x = -q * .455; m.castShadow = true; h.add(m); scene.add(h); return h; });
const doorHit = new T.Mesh(new T.PlaneGeometry(2.6, 3.4), new T.MeshBasicMaterial({ visible: false })); doorHit.position.set(HX, 1.6, .5); doorHit.userData = { door: 1 }; scene.add(doorHit); targets.push(doorHit);
const setDoor = k => { dl[0].rotation.y = -k * 1.9; dl[1].rotation.y = k * 1.9; };

/* ---------- gente ---------- */
const ppl = []; function addPerson(f) { const i = ppl.length, fi0 = FACES.indexOf(f), imgs = f ? [heads[fi0], ...(alts[fi0] ? [alts[fi0]] : [])] : [nataI], p = person(imgs, bodies[f ? fi0 + 1 : 0], i, [HEAD[f], HEAD[ALT[f]]]); p.f = f; p.g.visible = false; scene.add(p.g); ppl.push(p); const w = wins[i]; if (w) { w.p = p; w.hd = new T.Group(); w.ms = imgs.map((im, k) => { const W = 1.95 * Math.sqrt(500 / (im.height / im.width * 460)), m = card(im, W, .1, 2, true); m.position.set(0, -1.2, 0); m.visible = !k; w.hd.add(m); return m; }); w.hd.position.set(0, 0, .3); w.hd.scale.setScalar(.001); w.hd.visible = false; w.g.add(w.hd); } return p; }
const openWin = w => tw(.9, k => { w.k = k; w.hd.visible = true; w.lv[0].rotation.y = -k * 2.1; w.lv[1].rotation.y = k * 2.1; w.hd.scale.setScalar(Math.max(.001, k)); }, t => 1 - (1 - t) ** 3);
FACES.forEach(addPerson);
function label(t, bg = '#fff') { const [c, x] = canvas(720, 130); x.font = '700 62px "Archivo Black",sans-serif'; const w = Math.min(700, x.measureText(t).width + 60); x.fillStyle = bg; x.beginPath(); [[-w / 2, 14], [w / 2 - 6, 6], [w / 2, 118], [-w / 2 + 8, 124]].forEach(p => x.lineTo(360 + p[0], p[1])); x.fill(); x.fillStyle = '#14161a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 360, 68, 640); const m = new T.Mesh(new T.PlaneGeometry(5.4, .975), new T.MeshBasicMaterial({ map: tex(c), alphaTest: .5, side: T.DoubleSide })); m.renderOrder = 3; return m; }
function nameWin(w, n) { if (w.nm) w.g.remove(w.nm); w.nm = label(n, '#ffe39a'); w.nm.scale.setScalar(.42); w.nm.position.set(0, -1.32, .75); w.g.add(w.nm); }
function namePerson(p, n) { if (p.nm) p.g.remove(p.nm); const m = p.ms[0], im = m.userData.h || 2.2; p.nm = label(n, '#ffe39a'); p.nm.scale.setScalar(.62); p.nm.position.set(0, p.h.position.y + m.position.y + im + .22, .3); p.g.add(p.nm); }
FACES.forEach((f, i) => { if (NAMES[f]) { wins[i].auto = NAMES[f]; namePerson(ppl[i], NAMES[f]); } });

/* ---------- fogo de artifício de papel ---------- */
const NF = 1100, fm = new T.InstancedMesh(new T.PlaneGeometry(.17, .95), new T.MeshBasicMaterial({ side: T.DoubleSide }), NF), fx = []; fm.frustumCulled = false; for (let i = 0; i < NF; i++) { fm.setColorAt(i, new T.Color('#fff')); fm.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0)); } scene.add(fm); let fi = 0; const o3 = new T.Object3D(), col = new T.Color();
function strip(o, v, c, life, s, g) { const i = fi; fi = (fi + 1) % NF; fx[i] = { o, v, t: now(), life, s, g, r: rnd(-9, 9) }; col.set(c); fm.setColorAt(i, col); fm.instanceColor.needsUpdate = true; }
const FC = [['#ffe39a', '#ffffff'], ['#ff5fa2', '#ffc4d6'], ['#7fd0d8', '#ffffff'], ['#ff8a5c', '#ffe39a'], ['#ffffff', '#ff5fa2']];
function burst(x, y, z, R) { const [a, b] = pick(FC), n = 30, o = V(x, y, z); for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { const t = (i + r * .5) / n * 6.283, k = R * (1 - r * .3) * rnd(.93, 1.05); strip(o, V(Math.cos(t) * k, Math.sin(t) * k, rnd(-.2, .2) * k), r === 1 ? b : a, rnd(1.5, 2.1), 1.5 - r * .3, .9); } }
function confetti(x, y, z, n = 70) { for (let i = 0; i < n; i++) strip(V(x, y, z), V(rnd(-4, 4), rnd(1, 7), rnd(1, 5)), pick(pick(FC)), rnd(1.3, 2.4), .35, 5); }
function fwTick(t) { fm.visible = fx.some(Boolean); if (!fm.visible) return; for (let i = 0; i < NF; i++) { const p = fx[i]; if (!p) continue; const a = t - p.t, k = a / p.life; if (k >= 1) { fx[i] = null; o3.scale.setScalar(0); } else { const e = 1 - Math.exp(-3.2 * a); o3.position.copy(p.o).addScaledVector(p.v, e); o3.position.y -= p.g * a * a * .5; if (p.s > .5) o3.rotation.set(0, 0, Math.atan2(p.v.y, p.v.x) - Math.PI / 2); else o3.rotation.set(a * p.r, a * p.r * .7, a * p.r); const s = p.s * (k > .62 ? 1 - (k - .62) / .38 : Math.min(1, a * 6)); o3.scale.set(s, s, s); } o3.updateMatrix(); fm.setMatrixAt(i, o3.matrix); } fm.instanceMatrix.needsUpdate = true; }

/* socalcos do jardim, para ninguém tapar ninguém */
const stG = new T.Group(), stT = tex(stones), stM = [0, 1, 2].map(i => new T.MeshLambertMaterial({ map: stT, color: ['#ffffff', '#f3eefa', '#e9e4f4'][i] })); stT.wrapS = stT.wrapT = T.RepeatWrapping; stT.repeat.set(4, 1); scene.add(stG); { const m = new T.Mesh(new T.PlaneGeometry(46, 11), new T.MeshLambertMaterial({ map: tex(stones) })); m.rotation.x = -Math.PI / 2; m.position.set(0, .07, 9.4); m.receiveShadow = true; m.material.map.wrapS = T.RepeatWrapping; m.material.map.repeat.set(2, 1); scene.add(m); } let stK = '';
function steps(n, w) { const k = n + ':' + w; if (k === stK) return; stK = k; stG.children.forEach(m => m.geometry.dispose()); stG.clear(); for (let r = 1; r < n; r++) { const m = new T.Mesh(new T.BoxGeometry(w - r * .3, r * 1.9, 2.2), stM[r % 3]); m.position.set(0, r * .95, 4.85 - r * 2.2); m.castShadow = m.receiveShadow = true; stG.add(m); } }
const stoop = [-1, 1].map(q => { const m = new T.Mesh(new T.BoxGeometry(6, 1.8, 2), stM[1]); m.position.set(HX + q * 4.4, .9, 2.6); m.castShadow = m.receiveShadow = true; scene.add(m); return m; });
/* ---------- a sala: fica longe do resto, só se vê depois de passar a porta ---------- */
const RX = -300, PAREDE = '#c9e0f0', salaG = new T.Group(), estr = new T.Group(), grin = new T.Group(); salaG.position.x = RX; salaG.add(estr, grin); scene.add(salaG);
{ const w = new T.Mesh(new T.PlaneGeometry(140, 90), new T.MeshBasicMaterial({ map: tex(plain(2048, 64, PAREDE, PAREDE, (x, w, h) => { x.fillStyle = '#d5e7f4'; for (let i = 0; i < 70; i += 2) x.fillRect(i * w / 70, 0, w / 70, h); })) })); w.position.set(0, 30, -9); salaG.add(w);
  const f = new T.Mesh(new T.PlaneGeometry(140, 60), new T.MeshLambertMaterial({ map: (() => { const t = tex(plain(512, 512, C.creme, C.creme, (x, w) => { x.fillStyle = C.manteiga; const q = w / 4; for (let i = 0; i < 4; i++) for (let j = i % 2; j < 4; j += 2) x.fillRect(i * q, j * q, q, q); })); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(17.5, 7.5); return t; })() })); f.rotation.x = -Math.PI / 2; f.position.z = 21; f.receiveShadow = true; salaG.add(f); bx(140, .8, .2, '#fffaf0', 0, .4, -8.9, salaG);
  const cs = ['#ffe39a', '#ff9cc0', '#fffaf0', '#8dcbd5']; for (let i = -24; i <= 24; i++) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.42, 0, 0, 0, -.95, 0, .42, 0, 0], 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: cs[(i + 24) % 4], side: T.DoubleSide })); const a = ((i + 24) % 8 - 4) / 4; m.position.set(i * 1.02, a * a * .9, 0); m.rotation.z = a * .3; grin.add(m); } grin.position.z = -8.4; }
let lugar = [], sel = null, estK = '';
function salaSize(w, h, a, fit) { /* todos de corpo inteiro: escolhe o número de colunas que os deixa maiores */
  const n = ppl.length, alt = Math.max(...ppl.map(p => p.h.position.y + p.ms[0].position.y + (p.ms[0].userData.h || 2.2))) + .75, gx = 2.5, gy = alt + .25, topo = Math.min(.3, 95 / h); let best = null;
  for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), H = (r * gy + .9) / (1 - topo), d = fit(c * gx + (a < 1 ? .5 : 1.6), H); if (!best || d < best.d - .01) best = { c, r, H, d }; }
  const { r: R, H, d } = best, V2 = 2 * tan * d, mid = -.7 - Math.max(0, V2 - H) * .42 + V2 / 2; lugar = []; let k = 0; for (let r = 0; r < R; r++) { const c = Math.ceil((n - k) / (R - r)); for (let j = 0; j < c; j++, k++) lugar.push(V((j - (c - 1) / 2) * gx, r * gy, 1 - r * 2)); }
  P.sala = [V(RX, mid + 1.4, d + 1), V(RX, mid - .1, 0)]; P.sala0 = [V(RX, mid + .4, d * .55), V(RX, mid - .4, 0)]; grin.position.y = R * gy + 1.6;
  const i = ppl.indexOf(sel), q = i < 0 ? 0 : lugar[i].x, fd = fit(5, (alt + 1.2) / (1 - topo)), fv = 2 * tan * fd; P.foco = [V(RX + q, fv / 2 - .2, 4.5 + fd), V(RX + q, fv / 2 - .8, 4.5)];
  const K = R + ':' + gy.toFixed(2); if (K !== estK) { estK = K; estr.children.forEach(m => m.geometry.dispose()); estr.clear(); for (let r = 1; r < R; r++) { const t = r * gy; bx(60, t, 9, ['#f9d5dc', '#fbeed3', '#d9ebd0'][(r - 1) % 3], 0, t / 2, 1.9 - r * 2 - 4.5, estr); bx(60, .22, .3, '#fffaf0', 0, t - .11, 1.95 - r * 2, estr); } }
}
/* ---------- câmara ---------- */
const tan = Math.tan(35 / 2 * Math.PI / 180), P = {}; let from, to, ck = 1, spots = [], home = [], free = false, u = 0, ut = 0, fling = 0, dentro = false, ptr = { x: 0, y: 0, sx: 0, sy: 0 };
/* filas: quem já tem corpo de fotografia fica à frente, os outros atrás */
function lines(rows, most) { const n = ppl.length, has = i => !!HEAD[ppl[i].f]?.[2], o = ppl.map((_, i) => i).sort((a, b) => has(b) - has(a) || a - b), nb = o.filter(has).length, first = rows < 2 ? n : Math.min(n, Math.max(Math.ceil(n / rows), Math.min(nb, most))), out = []; let k = 0; for (let r = 0; r < rows; r++) { const c = r ? Math.ceil((n - k) / (rows - r)) : first; for (let j = 0; j < c; j++) out[o[k++]] = { r, k: j, c }; } return { at: out, first }; }
function size() {
  const w = cv.clientWidth, h = cv.clientHeight, a = w / h; suja = true; gl.setPixelRatio(Math.min(devicePixelRatio, dens)); gl.setSize(w, h, false); cam.aspect = a; cam.updateProjectionMatrix(); const tall = a < 1, fit = (W, H) => Math.max(W / (2 * tan * a), H / (2 * tan));
  P.sky = [V(2, 27, 12), V(2, 29, -46)]; P.wide = [V(0, 7, fit(tall ? 17 : 30, 17) - 4), V(0, tall ? 9 : 6.8, -8)]; const d = fit(11.2, HH + 7.6); P.house = [V(HX - (tall ? 0 : 3), HH * .6, d + 1), V(HX, HH * .5 + 2.1, 0)];
  const n = ppl.length, rows = tall ? Math.min(4, Math.ceil(n / 4)) : 2, L = lines(rows, tall ? 5 : 7), per = L.first, sp = tall ? (per > 4 ? 2.05 : 2.3) : 2.7, gd = fit(per * sp + (tall ? .8 : 3), tall ? 17 : 15.5); P.garden = [V(0, tall ? 15 : 13, gd + 6), V(0, tall ? gd * tan * .66 : 6, 0)]; steps(rows, per * sp + 1.6); /* em ecrãs altos os monumentos chegam-se para dentro */ gT.scale.setScalar(tall ? .56 : 1); gT.position.x = tall ? -3.3 : -10.5; gP.scale.setScalar(tall ? .86 : 1); gP.position.x = tall ? 4.9 : 10.5; gC.scale.setScalar(tall ? .66 : 1); { /* a ponte é sempre mais larga do que o ecrã: nunca se vê onde acaba */ const vis = 2 * tan * cam.aspect * (Math.max(P.garden[0].z, P.house[0].z) + 34) * 1.05, k = Math.max(1, (vis + (tall ? 11 : 17)) / 54); gB.scale.setScalar(k); gB.position.y = -1.5 - (k - 1) * 7; }
  { const R = tall ? 2 : 1, H = lines(R, 5), g = tall ? 1.72 : 2.55; home = ppl.map((_, i) => { const { r, k, c } = H.at[i], x = (k - (c - 1) / 2) * g; return V(HX + x + (x < 0 ? -1 : 1) * (tall ? .75 : .9), r * 1.8, 4.1 - r * 2.2); }); stoop.forEach(m => m.visible = tall); }
  P.porta = [V(HX, 1.7, .95), V(HX, 1.62, -3)]; salaSize(w, h, a, fit);
  ppl.map((p, i) => [Math.abs(home[i].x - HX) + home[i].y, p]).sort((a, b) => a[0] - b[0]).forEach(([, p], i) => p.vez = i);
  spots = ppl.map((_, i) => { const { r, k, c } = L.at[i], w = r ? Math.min(1.5, per / c) : 1; return V((k - (c - 1) / 2) * sp * w + (c === per && r % 2 ? .35 : 0), r * 1.9, 5 - r * 2.2); });
}
const go = async (n, d) => { from = [cam.position.clone(), look.clone()]; to = P[n]; at = n; ck = 0; await tw(d, k => ck = k); }; let at = 'sky'; const look = V(0, 0, 0); addEventListener('resize', () => { size(); if (!free) to = P[at]; }); size(); from = to = P.sky; cam.position.copy(to[0]); look.copy(to[1]);
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; });

/* ---------- ciclo ---------- */
gP.userData.front.castShadow = false; let k8 = 0, lt = 0, party = 0, tx = .15; const base = V(0, 0, 0);
function stop8() { /* tudo o que é papel mexe a 8 imagens por segundo */
  k8++; waves.forEach((m, i) => m.position.x = 14 + Math.sin(k8 * .16 + i * 1.8) * 1.3); sunCard.rotation.z = -(k8 >> 1) * .09; tx = (tx + (party ? .006 : .0032)) % 1; tram.position.set(58 - tx * 92, .05 + (k8 % 2) * .05, -8.2); tram.rotation.z = rnd(-.006, .006);
  if (k8 % 5 === 0) { for (const g of [gT, gP]) g.rotation.z = rnd(-.007, .007); trees.forEach(t => t.rotation.z = rnd(-.025, .025)); clouds.forEach((c, i) => c.rotation.z = Math.sin(k8 * .05 + i) * .05); moon.rotation.z = rnd(-.04, .04); }
  clouds.forEach((c, i) => { c.position.x += .025 + (i % 3) * .01; if (c.position.x > 70) c.position.x = -36; });
  for (const p of ppl) if (p.g.visible) { p.jump = Math.max(0, p.jump - .16); p.g.position.y = (p.by || 0) + dance(p, k8, party) + Math.sin(p.jump * Math.PI) * 1.6 + Math.abs(Math.sin(k8 * 1.25 + p.ph)) * Math.min(.75, (p.sp || 0) * .07); }
  for (const w of wins) if (w.k) { const a = Math.sin(k8 * .5 + w.ph) * .13; w.hd.rotation.z = a + rnd(-.02, .02); w.hd.rotation.y = a * 2; if (w.ms.length > 1) w.ms.forEach((m, i) => m.visible = i === (a > 0 ? 0 : 1)); w.gm.emissiveIntensity = w.k * night * 1.1; }
  fwTick(now());
}
/* só se desenha quando há alguma coisa diferente para ver: parada, a cena são 8 imagens por segundo */
const uC = V(0, 0, 0), uL = V(0, 0, 0); let real = 0; const loop = () => {
  const rt = performance.now() / 1000, bruto = rt - (real || rt), dt = Math.min(.045, bruto); real = rt; clk += dt * (pressa && !free ? 4 : 1); const t = clk; for (const q of [...tws]) { const k = Math.min(1, (t - q.s) / q.d); q.f(q.e(k)); if (k === 1) { tws.delete(q); q.r(); } } const passo = t - lt > (calm ? .5 : .125), anima = tws.size > 0; if (passo) { lt = t; stop8(); }
  walk(dt); { const k = 1 - Math.exp(-dt * (tilt.on ? 9 : 3)); ptr.sx += (ptr.x - ptr.sx) * k; ptr.sy += (ptr.y - ptr.sy) * k; } base.lerpVectors(from[0], to[0], ck); look.lerpVectors(from[1], to[1], ck); cam.position.copy(base); { const z = clamp((base.z - 1) / 22); cam.position.x += ptr.sx * (tilt.on ? 6.5 : 2.4) * z; cam.position.y = Math.max(Math.min(2.5, base.y), cam.position.y - ptr.sy * (tilt.on ? 5 : 1) * z); } cam.lookAt(look);
  sun.position.set(look.x + 7, 26, 26); /* longe: a ponte e o Cristo Rei acompanham a câmara e parecem parados */ gB.position.x = base.x + 3; gC.position.x = base.x + (cam.aspect < 1 ? 5.6 : 20); sun.target.position.set(look.x, 0, 0); const X = look.x, tall = cam.aspect < 1, sx = tall ? 3.6 : 11; const dn = suave(clamp(1 - u)) * (free || at === 'garden' ? (free ? 1 : ck) : 0); sunCard.position.set(X + (tall ? -sx : sx), 20.5 - night * 34 - (tall ? 1 : 3.5) - dn * (tall ? 8 : 3.8), -27); moon.position.set(X - sx * (tall ? 1 : .9), -12 + Math.max(0, night - .35) / .65 * (tall ? 32 : 28.500) - dn * (tall ? 7 : 3), -28); const mexe = suja || passo || anima || ppl.some(p => Math.abs(p.v) > .002), olhar = uL.distanceToSquared(look) > 1e-7; if (mexe || olhar || uC.distanceToSquared(cam.position) > 1e-7) { gl.shadowMap.needsUpdate = passo || (!touch && (mexe || olhar)); suja = false; uC.copy(cam.position); uL.copy(look); gl.render(scene, cam); }
  /* telemóvel que não acompanha: menos píxeis em vez de menos fluidez */ if (free || indo) { lento = clamp(lento + (bruto > .026 && bruto < .2 ? 1 : -1), 0, 60); if (lento > 24 && dens > 1.25) { dens -= .25; lento = 0; size(); } }
};

/* inclinar o telemóvel muda o ponto de vista. A posição de descanso acompanha devagar a mão de quem segura */
const tilt = { on: false, asked: false, q: new T.Quaternion(), q0: new T.Quaternion(), e: new T.Euler(), t: 0 }, needAsk = typeof DeviceOrientationEvent !== 'undefined' && !!DeviceOrientationEvent.requestPermission;
function onTilt(e) {
  if (e.beta === null || calm) return; const r = Math.PI / 180, t = performance.now() / 1000; tilt.q.setFromEuler(tilt.e.set(e.beta * r, (e.alpha || 0) * r, -e.gamma * r, 'YXZ'));
  if (!tilt.on) { tilt.on = true; tilt.q0.copy(tilt.q); } else tilt.q0.slerp(tilt.q, 1 - Math.exp(-Math.min(.1, t - tilt.t) / 7)); tilt.t = t;
  const d = tilt.q0.clone().invert().multiply(tilt.q), s = d.w < 0 ? -2 : 2, a = (screen.orientation?.angle ?? window.orientation ?? 0) * r, X = d.x * s, Z = d.z * s, up = X * Math.cos(a) - Z * Math.sin(a), side = Z * Math.cos(a) + X * Math.sin(a), M = .3; ptr.x = clamp(side / M, -1, 1); ptr.y = clamp(-up / M, -1, 1);
}
async function askTilt() { if (tilt.asked) return; tilt.asked = true; try { if (needAsk && await DeviceOrientationEvent.requestPermission() !== 'granted') return; addEventListener('deviceorientation', onTilt); } catch { tilt.asked = false; } }
if (touch && !needAsk) askTilt(); if (touch && needAsk) addEventListener('click', askTilt);

/* ---------- fluxo ---------- */
const A = $('#act'); let run = 0, picking = null, busy = false;
const nightfall = (d = 7) => { const n = night; return n >= 1 ? Promise.resolve() : tw(d, k => setNight(n + (1 - n) * k), t => t); }, item = () => ask(A, 'Eu levo…', 'Levar', 30, bring);
function chips() { $('#its').replaceChildren(...(me?.items || []).slice(-5).map(t => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-label', 'Tirar ' + t); b.onclick = () => { me.items.splice(me.items.indexOf(t), 1); setMe(me); chips(); }; return b; })); }
const mineP = () => me?.face ? ppl.find(p => p.f === me.face) : ppl[ppl.length - 1];
/* passeio: o scroll puxa a câmara e cada pessoa segue-a com a sua inércia */
/* primeira visita: uma linha de tempo presa ao scroll, que anda para a frente e para trás.
   0–.28 cai a noite · .28–.62 caminho até casa · .62–.84 entram pela porta · .84–1 a sala */
let desce = false, T0 = 0, Tt = 0, auto = false, pronto = false, frente = true;
function scrub(dt) {
  if (Math.abs(fling) > .001 && !drag && !busy) { Tt = clamp(Tt + fling * .5 * dt); fling *= Math.exp(-3.2 * dt); }
  if (frente && !drag && !busy && !auto && Math.abs(fling) < .05 && Tt > .93) Tt = 1;
  const antes = T0, max = (calm ? 99 : auto ? .2 : 3.5) * dt; T0 += clamp((Tt - T0) * (1 - Math.exp(-(calm ? 30 : 14) * dt)), -max, max); if (Math.abs(Tt - T0) < 2e-4) T0 = Tt; const anda = T0 !== antes; if (anda) suja = true;
  if (!busy) { const n = clamp(T0 / .28); if (n !== night) setNight(n); }
  u = ut = clamp((T0 - .28) / .34); const e = clamp((T0 - .62) / .22), r = clamp((T0 - .84) / .16), n = ppl.length, la = r > 0;
  if (la !== sala) { sala = la; setNight(night); ppl.forEach(p => { p.off = 0; p.en = 0; p.g.visible = true; p.g.scale.setScalar(1); }); if (!la) $('#v').hidden = true; }
  if (sala) { from = P.sala0; to = P.sala; ck = suave(r); const q = clamp(r / .6); $('#v').hidden = q >= 1; if (q < 1) recorte(q); ppl.forEach((p, i) => { const k = clamp((r - .12 - (i % 4) * .07) / .5); p.off = (lugar[i].x < 0 ? -1 : 1) * 16 * (1 - k) ** 2; p.anda = anda; }); }
  else { setDoor(suave(clamp(e * 3.5))); if (e > 0) { from = P.house; to = P.porta; ck = suave(clamp((e - .3) / .7)); } else { from = P.garden; to = P.house; ck = suave(u); } ppl.forEach(p => { p.en = clamp((e - .1 - .5 * p.vez / n) / .28); p.g.visible = p.en < 1; p.anda = anda; }); }
  if (!busy && !pronto && T0 > .985) { pronto = true; quem(); } else if (pronto && T0 < .97) { pronto = false; picking = null; titulo(''); inicio(); }
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), suave = k => k * k * (3 - 2 * k);
function walk(dt) {
  if (free && !me) scrub(dt); else if (free) { if (Math.abs(fling) > .001 && !drag) { ut = clamp(ut + fling * dt); fling *= Math.exp(-3.2 * dt); } u += (ut - u) * (1 - Math.exp(-(calm ? 30 : 4) * dt)); from = P.garden; to = P.house; ck = suave(u); if (dentro && u < .82) indoors(false); hint(); }
  if (sala) return ppl.forEach((p, i) => { const l = lugar[i], q = p.sel || 0; p.g.position.x = RX + l.x + (p.off || 0); p.g.position.z = l.z + (4.5 - l.z) * q; p.by = l.y * (1 - q); p.sp = (p.off && p.anda !== false) || (q > 0 && q < 1) ? 9 : 0; p.g.rotation.set(0, 0, p.off ? -.12 * Math.sign(p.off) : 0); });
  ppl.forEach((p, i) => { const s = spots[i], h = home[i]; p.x ??= s.x; p.y ??= s.y; p.off ??= 0; p.u ??= u; p.v ??= 0; const f = 1 - Math.exp(-6 * dt); p.x += (s.x - p.x) * f; p.y += (s.y - p.y) * f;
    if (calm) { p.u = u; p.v = 0; } else { const q = me ? 1 : 9, K = (26 + (i * 7 % 5) * 7) * q; p.v += ((u - p.u) * K - p.v * (5.2 + (i % 3) * .8) * Math.sqrt(q) * 1.1) * dt; p.u += p.v * dt; }
    const k = suave(clamp(p.u)), sp = p.v * (HX / 1); p.g.position.x = p.x + (h.x - p.x) * k + (p.u < 0 ? p.u : p.u > 1 ? p.u - 1 : 0) * 30 + p.off; p.g.position.z = s.z + (h.z - s.z) * k; p.by = p.y * clamp(1 - k * 9) + h.y * clamp((k - .86) / .12);
    p.sp = Math.abs(sp) + (p.off ? 9 : 0); p.g.rotation.z = clamp(-sp * .014, -.24, .24); p.g.rotation.y = clamp(sp * .03, -.5, .5); if (p.en) { p.g.position.x += (HX - p.g.position.x) * p.en; p.g.position.z += (.7 - p.g.position.z) * p.en; p.by *= 1 - Math.min(1, p.en * 2); p.sp = p.anda === false ? 0 : 9; p.g.scale.setScalar(1 - p.en * .35); } else p.g.scale.setScalar(1); });
}
let hs = '';
function hint() { for (const w of wins) if (w.nm) w.nm.visible = w.k > .5; const t = busy ? '' : !me ? '' : dentro ? 'Toca aqui para saírem' : u < .1 ? (touch ? 'Arrasta para ir até à casa →' : 'Faz scroll para ir até à casa →') : u > .9 ? 'Toca aqui para entrarem' : ''; if (t !== hs) { hs = t; $('#hint').textContent = t; $('#hint').hidden = !t; } $('#its').style.visibility = u > .5 ? 'hidden' : ''; }
/* entrar em casa: cada um aparece à sua janela */
function indoors(on) { dentro = on; tw(.5, setDoor).then(() => wait(.8)).then(() => tw(.5, k => setDoor(1 - k))); ppl.forEach((p, i) => setTimeout(() => { if (dentro !== on) return; p.g.visible = !on; if (!on) p.jump = 1; const w = wins[i]; if (w?.p) { if (on) openWin(w); else closeWin(w); } }, on ? 250 + i * 80 : i * 30)); }
const closeWin = w => tw(.4, k => { const q = 1 - k; w.k = q; w.hd.visible = q > 0; w.lv[0].rotation.y = -q * 2.1; w.lv[1].rotation.y = q * 2.1; w.hd.scale.setScalar(Math.max(.001, q)); });
let drag = null, moved = 0; let pressa = false; /* quem arrasta durante a descida não espera: ela acelera e o gesto conta */
const push = d => { if (!free && at !== 'garden' && at !== 'sky') return; if (!free && !me && desce) { pressa = true; frente = true; Tt = clamp(Tt + Math.max(0, d) * .62, 0, .5); return; } if (!free || busy) return; if (!me) { auto = false; frente = d > 0; Tt = clamp(Tt + d * .62); return; } ut = clamp(ut + d); };
addEventListener('wheel', e => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; push(clamp(d * (e.deltaMode ? 24 : 1), -160, 160) * .0007); }, { passive: true });
cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, t: e.timeStamp }; moved = 0; fling = 0; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (!drag) return; const dx = drag.x - e.clientX, dy = drag.y - e.clientY, d = (Math.abs(dx) > Math.abs(dy) ? dx : dy) / Math.min(cv.clientWidth, 700) * .85, dt = Math.max(8, e.timeStamp - drag.t) / 1000; moved += Math.hypot(dx, dy); if (moved > 8) { push(d); fling = fling * .6 + clamp(d / dt, -2.4, 2.4) * .4; } drag = { x: e.clientX, y: e.clientY, t: e.timeStamp }; });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (drag && e.timeStamp - drag.t > 90) fling = 0; drag = null; if (busy) fling = 0; });
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.key === 'ArrowRight') push(.16); if (e.key === 'ArrowLeft') push(-.16); });
/* entram aos saltos, dos dois lados */
function arrive() { ppl.forEach((p, i) => { p.g.visible = true; const x = (spots[i].x < 0 ? -1 : 1) * (cam.aspect < 1 ? 9 : 17); p.off = x; tw(1.2 + (i % 5) * .18, k => { p.off = x * (1 - k); }, t => 1 - (1 - t) ** 2); }); }
const showAll = () => ppl.forEach(p => p.g.visible = true);
async function bring(t) { me.items.push(t); setMe(me); chips(); const p = mineP(), m = label(t, pick(['#fff', '#ffe39a', '#ffc4d6'])), b = V(p.g.position.x, p.by + 2.6, p.g.position.z + .6), a = V(b.x * .5, 1, b.z + 6); scene.add(m); await tw(1.1, k => { const q = Math.floor(k * 10) / 10; m.position.lerpVectors(a, b, q); m.position.y += Math.sin(q * Math.PI) * 3; m.rotation.z = Math.sin(q * 9) * .2; m.scale.setScalar(.95 - q * .3); }); p.jump = 1; confetti(b.x, b.y + 1, b.z + .4, 50); await wait(.9); scene.remove(m); }
function nomes() { const p = mineP(), i = ppl.indexOf(p); namePerson(p, me.name); if (wins[i]) nameWin(wins[i], me.name); wins.forEach((w, k) => { if (k !== i && w.auto && w.p) nameWin(w, w.auto); }); return p; }
function enter() { const p = nomes(); p.jump = 1; confetti(p.g.position.x, p.by + 3, p.g.position.z + .6); item(); chips(); nightfall(); }
/* ---------- começar: entram todos em casa, alinham-se na sala e cada um diz quem é ---------- */
let indo = false, vez = 0; const botao = (t, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = fn; return b; }, linha = (...x) => { const p = document.createElement('p'); p.append(...x); A.replaceChildren(p); };
const titulo = t => { $('#q').textContent = t; $('#q').hidden = !t; }, menu = (...on) => { for (const k of ['tr', 'sa']) $('#' + k).hidden = !on.includes(k); };
const inicio = () => { menu(); const b = botao(touch ? 'Arrasta para ir até à casa' : 'Faz scroll para ir até à casa', () => { if (desce) pressa = true; if (desce || (free && !busy)) { fling = 0; auto = true; Tt = 1; } }), s = document.createElement('span'); b.className = 'vai'; s.textContent = '→'; s.setAttribute('aria-hidden', 'true'); b.append(s); linha(b); }, porta = () => { if (me) indoors(!dentro); else { auto = true; Tt = 1; } };
/* papel amarelo com uma porta recortada, que cresce ou encolhe */
const recorte = q => { const w = q * 54, t = 58 - q * 62, e = 58 + q * 46; $('#v').style.clipPath = `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${50 - w}% ${t}%,${50 + w}% ${t + q}%,${50 + w}% ${e}%,${50 - w}% ${e}%,${50 - w}% ${t}%)`; };
const vao = (a, b, d) => { $('#v').hidden = false; return tw(d, k => recorte(Math.round((a + (b - a) * k) * 12) / 12)).then(() => { if (b) $('#v').hidden = true; }); };
function quem() { titulo('Quem és tu?'); menu(); const s = document.createElement('span'); s.textContent = 'Toca em ti.'; linha(s, botao('Não estou aqui', () => picking?.(0))); picking = f => { picking = null; eu(f); }; }
const escolha = (q, l) => new Promise(r => { titulo(q); linha(...l.map(t => botao(t, () => r(t)))); }), escreve = (q, ph, b, n) => new Promise(r => { titulo(q); ask(A, ph, b, n, r); });
async function eu(f) {
  free = false; T0 = Tt = 1; fling = 0; $('#v').hidden = true;
  const id = ++vez, ainda = () => id === vez && sala; let p = ppl.find(p => p.f === f); if (!p) { p = addPerson(0); p.off = 12; p.g.visible = true; tw(.9, k => p.off = 12 * (1 - k)); }
  sel = p; size(); p.jump = 1; tw(.9, k => { if (sel === p) p.sel = k; }); go('foco', 1.3); menu('tr'); A.replaceChildren(); nightfall();
  const nome = NAMES[f] || await escreve('Como te chamas?', 'O teu nome', 'Sou eu', 18); if (!ainda()) return; setMe({ name: nome, face: f, items: [] }); nomes(); confetti(RX + lugar[ppl.indexOf(p)].x, 3.6, 5.2);
  const vem = await escolha('Vens à festa?', ['Vou!', 'Talvez', 'Não posso']); if (!ainda()) return; A.replaceChildren(); if (vem === 'Vou!') { p.jump = 1; confetti(RX + lugar[ppl.indexOf(p)].x, 3.6, 5.2, 110); await wait(.7); if (!ainda()) return; }
  if (vem !== 'Não posso') { const leva = escreve('O que levas?', 'Eu levo…', 'Levar', 30); menu('tr', 'sa'); const t = await Promise.race([leva, new Promise(r => $('#sa').onclick = () => r(''))]); if (!ainda()) return; A.replaceChildren(); menu(); if (t) { await bring(t); if (!ainda()) return; } }
  me.vem = vem; setMe(me); titulo(vem === 'Vou!' ? 'Até dia 31!' : vem === 'Talvez' ? 'Ficamos à espera!' : 'Fica para a próxima!'); menu(); A.replaceChildren(); await wait(1.3); if (ainda()) sair();
}
$('#tr').onclick = () => { if (!sel) return; vez++; const p = sel, i = ppl.indexOf(p), f = p.f; sel = null; setMe(null); chips(); if (!f) { scene.remove(p.g); ppl.splice(i, 1); const w = wins[i]; if (w) { w.g.remove(w.hd); if (w.nm) w.g.remove(w.nm); w.p = w.hd = w.nm = w.ms = null; } } else { if (!NAMES[f] && p.nm) { p.g.remove(p.nm); p.nm = null; } const a = p.sel; tw(.6, k => p.sel = a * (1 - k)); } size(); quem(); const id = vez; go('sala', 1).then(() => { if (id === vez && sala) { T0 = Tt = 1; pronto = true; free = true; } }); };
/* sair: a porta fecha-se atrás de nós e estão todos à janela */
async function sair() {
  vez++; indo = busy = true; picking = null; A.replaceChildren(); menu(); await vao(1, 0, .8); sala = false; sel = null; setNight(night); ppl.forEach(p => { p.sel = p.off = p.en = 0; p.u = 1; p.v = 0; p.g.visible = false; }); size(); u = ut = 1; dentro = true; titulo(''); setDoor(1);
  from = to = P.porta; ck = 1; await wait(.12); $('#v').hidden = true; const fora = go('house', 2.4); await wait(1.1); tw(.6, k => setDoor(1 - k)); ppl.forEach((p, i) => setTimeout(() => { if (dentro && wins[i]?.p) openWin(wins[i]); }, i * 80)); await fora;
  free = true; indo = busy = false; if (me) { nomes(); item(); chips(); menu(); } else { T0 = Tt = .62; pronto = false; inicio(); }
}
const ray = new T.Raycaster(); cv.onclick = e => { const r = cv.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); if (moved > 8) return; { const hit = ppl.filter(p => p.g.visible && ray.intersectObject(p.g, true).length), far = p => { const v = V(p.g.position.x, p.g.position.y + p.h.position.y + .9, p.g.position.z).project(cam); return Math.hypot(((v.x + 1) / 2 * r.width) - (e.clientX - r.left), ((1 - v.y) / 2 * r.height) - (e.clientY - r.top)); }, p = hit.sort((a, b) => far(a) - far(b))[0]; if (p) return picking ? picking(p.f) : void (p.jump = 1); } const h = ray.intersectObjects(targets, false)[0]?.object.userData; if (!h) return; if (h.door && u > .85) return porta(); if (picking && h.k && h.p) return picking(h.p.f); if (h.k) { confetti(h.g.position.x, h.g.position.y, 1.4, 26); } };
async function midnight() {
  if (sala && !free && !indo) await sair(); if (busy) return; busy = true; const id = run; $('#its').hidden = true; $('#foot').inert = true; if (night < 1) { const n = night; tw(2.6, k => setNight(n + (1 - n) * k), t => t); }
  if (dentro) { indoors(false); await wait(.8); } fling = 0; const far = u > .08; ut = 0; auto = false; if (!me) Tt = Math.min(Tt, .28); showAll(); /* voltam todos a correr para o jardim */
  while (u > .012) await wait(.1); if (far) await wait(.8); ppl.forEach((p, i) => setTimeout(() => p.jump = 1, i * 90)); await wait(1.4);
  for (let i = 10; i; i--) { if (id !== run) return; $('#n').replaceChildren(ransom(String(i), i * 77)); if (i < 4) ppl.forEach(p => p.jump = .7); await new Promise(r => setTimeout(r, 1000)); }
  party = 1; $('#n').className = 'w'; $('#n').replaceChildren(ransom('Feliz 2027', 21)); setDoor(0); const tall = cam.aspect < 1, R = tall ? 5 : 12;
  for (let i = 0; i < (calm ? 10 : 32); i++) { burst(rnd(-R, R), rnd(tall ? 11 : 8.500, tall ? 19 : 14), rnd(-24, -17), rnd(2.8, 5.4)); if (i === 7) { $('#n').replaceChildren(); } if (i % 3 === 0) ppl.forEach(p => { if (Math.random() < .6) p.jump = 1; }); if (i % 6 === 0) confetti(rnd(-4, 4), 7, 3, 60); await new Promise(r => setTimeout(r, calm ? 1100 : 430)); }
  party = 0; $('#n').replaceChildren(); $('#n').className = ''; $('#foot').inert = false; busy = false; if (!me) { T0 = Tt = .28; inicio(); } $('#its').hidden = false;
}
$('#hint').onclick = () => { if (!free || busy) return; if (u > .85) porta(); else { fling = 0; ut = 1; } };
/* contagem: cada algarismo é um recorte de revista, e só troca de papel e de letra quando muda */
const PAPEL = [['#f7c600', '#14161a'], ['#14161a', '#fff'], ['#ffb9d6', '#a30d1f'], ['#a9dbe3', '#14161a'], ['#e4574a', '#fff']], LETRA = ['"Archivo Black"', '"Abril Fatface"', 'Anton', '"Courier Prime"'], conta = $('#t'), algs = []; let falta = '';
const unid = ['dias', 'horas', 'min', 'seg'].map(n => { const u = document.createElement('span'), b = document.createElement('b'), l = document.createElement('small'); u.setAttribute('aria-hidden', 'true'); for (let k = 0; k < 2; k++) { const i = document.createElement('i'); algs.push({ i, d: '', p: -1, f: -1 }); b.append(i); } l.textContent = n; u.append(b, l); conta.append(u); return l; });
const outro = (n, ...nao) => { let k; do k = Math.random() * n | 0; while (nao.includes(k)); return k; };
function contagem(c) {
  if (!c.s) { if (falta !== 'fim') { falta = 'fim'; conta.className = 'fim'; conta.textContent = 'Feliz ano novo!'; conta.removeAttribute('aria-label'); } return; }
  const [h, m, s] = c.hms.split(':'), d = String(Math.min(99, c.d)).padStart(2, '0'), t = d + h + m + s;
  algs.forEach((a, k) => { if (a.d === t[k]) return; a.d = t[k]; a.p = outro(PAPEL.length, a.p, algs[k ^ 1].p); a.f = outro(LETRA.length, a.f); const r = () => (Math.random() * 9).toFixed(0), R = () => (100 - Math.random() * 9).toFixed(0); a.i.textContent = a.d; a.i.style.cssText = `background:${PAPEL[a.p][0]};color:${PAPEL[a.p][1]};font-family:${LETRA[a.f].replace(/"/g, "'")},sans-serif;rotate:${rnd(-5, 5).toFixed(1)}deg;clip-path:polygon(${r()}% ${r()}%,${R()}% ${r()}%,${R()}% ${R()}%,${r()}% ${R()}%)`; });
  const q = `Faltam ${c.d} dias, ${+h} horas e ${+m} minutos`; if (q !== falta) { falta = q; conta.setAttribute('aria-label', q); unid[0].textContent = c.d === 1 ? 'dia' : 'dias'; unid[1].textContent = +h === 1 ? 'hora' : 'horas'; }
}
clock(contagem, async () => { while (indo) await wait(.1); midnight(); });
setNight(0);
const pede = new URLSearchParams(location.search); if (pede.has('novo')) { setMe(null); history.replaceState(null, '', location.pathname); } if (me && !me.vem) setMe(null); /* respostas de uma versão antiga */ if (me && !me.face) { addPerson(0); size(); }
/* aquece tudo antes de começar: as imagens passam para a placa gráfica com a câmara já no jardim */
showAll(); from = to = P.garden; ck = 1; busy = true; loop(); wins.forEach(w => { if (w.p) w.hd.scale.setScalar(1); }); gl.compile(scene, cam); scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'emissiveMap']) if (m[k]) gl.initTexture(m[k]); }); wins.forEach(w => { if (w.p) w.hd.scale.setScalar(.001); });
/* já estão na placa gráfica: as cópias em memória podem ir embora. Se o telemóvel perder a placa em segundo plano, recarrega */
{ const la = t => gl.properties.get(t).__version === t.version, fica = new Set([...folhas].filter(t => !la(t)).map(t => t.image)); folhas.forEach(t => { if (la(t) && !fica.has(t.image)) t.image.width = t.image.height = 0; }); folhas.clear(); folhas.add = () => {}; }
cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', () => location.reload());
if (!calm) { /* começa lá em cima, no céu, e desce até ao jardim enquanto chegam todos aos saltos */
  ppl.forEach(p => p.off = 99); from = to = P.sky; at = 'sky';
}
gl.setAnimationLoop(loop); await new Promise(r => setTimeout(r, 60)); document.body.classList.add('ok');
if (!me) inicio(); if (!calm) { desce = true; await wait(.25); const down = go('garden', 2.8); await tw(.7, () => {}); arrive(); await down; desce = false; }
at = 'garden'; busy = false; free = true; if (me) enter(); if (pede.has('meia-noite')) midnight();
