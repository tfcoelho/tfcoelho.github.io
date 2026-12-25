import * as T from 'three';
/* Oficina de papel: folhas de revista rasgadas, cartões recortados e corpos articulados. */
export const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const folhas = new Set();
export function tex(c) { const t = new T.CanvasTexture(c); folhas.add(t); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
const WORDS = ['passagem', 'de ano', 'Belém', 'Lisboa', '2027', 'festa', 'Tejo', 'doze passas', 'meia-noite', 'jardim'];
const FONTS = ['Anton', '"Abril Fatface"', '"Archivo Black"', 'Georgia'];
/* recheio com ar de página impressa */
export function print(x, w, h, [bg, mid, ink], kind, photo) {
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  if (kind === 'foto' && photo) { const k = Math.random() * 2 | 0; x.drawImage(photo, 404 + k * 400, 4, 392, 392, 0, 0, w, h); x.globalAlpha = .42; x.fillStyle = bg; x.fillRect(0, 0, w, h); x.globalAlpha = 1; }
  if (kind === 'letra') { x.fillStyle = mid; x.font = `${h * 1.25}px ${pick(FONTS)}`; x.save(); x.translate(w * rnd(-.1, .2), h * rnd(.85, 1.1)); x.rotate(rnd(-.25, .25)); x.fillText(pick(WORDS), 0, 0); x.restore(); }
  if (kind === 'texto') { const a = rnd(-.12, .12), s = h / 22; x.save(); x.rotate(a); x.fillStyle = mid; x.font = `${s * 3.4}px ${pick(FONTS)}`; x.fillText(pick(WORDS), w * .12, h * .24); x.fillStyle = ink; x.globalAlpha = .5; for (let c = 0; c < 3; c++) for (let l = 0; l < 13; l++) x.fillRect(w * (.12 + c * .28), h * .32 + l * s * 1.15, w * .24 * (l === 12 ? .5 : rnd(.86, 1)), s * .42); x.restore(); x.globalAlpha = 1; }
  if (kind === 'ponto') { x.fillStyle = mid; const s = w / 26; for (let j = 0; j < h / s + 1; j++) for (let i = 0; i < 28; i++) { x.beginPath(); x.arc((i + (j % 2) / 2) * s, j * s, s * .62 * (j * s / h) ** .8, 0, 7); x.fill(); } }
  if (kind === 'faixa') { x.fillStyle = mid; for (let i = 0; i < 9; i += 2) x.fillRect(0, h * i / 9, w, h / 9); }
}
/* contorno rasgado com fibra branca */
function edge(w, h, m, j) { const p = [], n = 9, seg = (ax, ay, bx, by, nx, ny) => { let o = 0; for (let i = 0; i < n * 5; i++) { const t = i / (n * 5); if (i % 5 === 0) o = rnd(-1, 1); const d = m + (o * .6 + rnd(-.35, .35)) * j; p.push([ax + (bx - ax) * t + nx * d, ay + (by - ay) * t + ny * d]); } }; seg(0, 0, w, 0, 0, 1); seg(w, 0, w, h, -1, 0); seg(w, h, 0, h, 0, -1); seg(0, h, 0, 0, 1, 0); return p; }
const path = (x, p) => { x.beginPath(); p.forEach(q => x.lineTo(q[0], q[1])); x.closePath(); };
export function torn(w, h, fill, j = .05) { const [c, x] = canvas(w, h), s = Math.min(w, h), o = edge(w, h, s * .06, s * j), [f, y] = canvas(w, h); path(x, o); x.fillStyle = '#fff'; x.fill(); const i = edge(w, h, s * .095, s * j * .9); path(y, i); y.clip(); fill(y, w, h); x.globalCompositeOperation = 'source-atop'; x.drawImage(f, 0, 0); return c; }
export const mat = (map, o = {}) => new T.MeshLambertMaterial({ map, alphaTest: .5, side: T.DoubleSide, ...o });
/* cartão com espessura: a imagem à frente e várias camadas brancas atrás */
const feitas = new Map(); /* a mesma fotografia serve à pessoa e à janela dela */
const faces = img => { if (feitas.has(img)) return feitas.get(img); const [c, x] = canvas(img.width, img.height); x.drawImage(img, 0, 0); const [d, y] = canvas(img.width / 4 | 0, img.height / 4 | 0); y.drawImage(img, 0, 0, d.width, d.height); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#efe9df'; y.fillRect(0, 0, d.width, d.height); const r = [tex(c), mat(tex(d))]; feitas.set(img, r); return r; };
const leve = matchMedia('(pointer:coarse)').matches;
export function card(img, w, depth = .3, n = 5, lit = false) {
  if (leve) n = Math.ceil(n / 2);
  const k = img.height / img.width, [front, bm] = faces(img);
  const g = new T.Group(), geo = new T.PlaneGeometry(w, w * k).translate(0, w * k / 2, 0), f = new T.Mesh(geo, lit ? new T.MeshBasicMaterial({ map: front, alphaTest: .5, side: T.DoubleSide }) : mat(front, { emissive: '#ffd9a0', emissiveMap: front, emissiveIntensity: 0 })); f.castShadow = true; g.add(f); for (let i = 1; i <= n; i++) { const m = new T.Mesh(geo, bm); m.position.z = -depth * i / n; m.updateMatrix(); m.matrixAutoUpdate = false; g.add(m); } g.userData.front = f; g.userData.h = w * k; return g;
}
export function sheet(c, w, h, o) { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat(tex(c), o)); m.castShadow = m.receiveShadow = true; return m; }
/* folha lisa: uma cor, grão fino e, se fizer falta, um tom mais claro para um lado */
export function plain(w, h, a, b = a, draw) { const [c, x] = canvas(w, h), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, w, h); if (draw) draw(x, w, h); for (let i = 0; i < w * h / 260; i++) { x.fillStyle = Math.random() < .5 ? '#ffffff16' : '#3a2a4a0d'; x.fillRect(Math.random() * w, Math.random() * h, rnd(1, 5), 1); } return c; }
/* faixa de papel larga, com a beira de cima rasgada à mão */
export function band(w, h, a, b, amp, seed, draw) { const p = plain(w, h, a, b, draw), [c, x] = canvas(w, h), line = (o, j) => { x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 6) x.lineTo(i, amp * 1.6 + o + Math.sin(i / w * 6.283 * 3 + seed) * amp + Math.sin(i / w * 6.283 * 7 + seed * 2) * amp * .35 + rnd(-j, j)); x.lineTo(w, h); x.closePath(); }; x.fillStyle = b; line(0, .7); x.fill(); x.fillStyle = '#ffffff59'; x.fill(); x.save(); line(3.5, .7); x.clip(); x.drawImage(p, 0, 0); x.restore(); return c; }

/* ---------- pessoas: cabeça grande, corpo pequeno ---------- */
/* sempre a mesma pose: braços um pouco afastados, pernas ligeiramente abertas; só a cabeça mexe */
const ALTO = 2.21, INCL = .22; /* altura do queixo; quanto o corpo se inclina quando a cabeça balança */
export function person(heads, body, i, cut = [], k = 1) {
  const g = new T.Group(), z = cut[0]?.[2] || 1, b = card(body, 1.75 * z * k, .1, 2, true), h = new T.Group(), /* assenta na sola: por baixo dela há uma margem na imagem, maior nos corpos desenhados */ y = .03 - (body.width < 600 ? .0788 : .0145) * 1.75 * z * k; b.position.y = y; g.add(b); /* o queixo fica à mesma altura acima dos pés em toda a gente, um pouco afastado do corpo, para se ver o peito */ h.position.set(0, (cut[0] ? ALTO : 2.21) * z - .12 + y, .14);
  const ms = heads.map((im, k) => { const q = cut[k], w = q ? 2.25 * q[0] / 335 : 2.2 * Math.sqrt(500 / (im.height / im.width * 460)), m = card(im, w, .1, 2, true); if (q) m.position.set(-(q[3] || 0) / 100, .12 - (q[4] || 0) - q[1] * w * im.height / im.width, 0); m.userData.h = w * im.height / im.width; m.visible = !k; h.add(m); return m; }); g.add(h);
  return { g, h, b, ms, ph: i * 1.7, jump: 0 };
}
export function dance(p, k, party) { const t = k * (party ? .8 : .5) + p.ph, a = Math.sin(t) * (party ? .2 : .13); p.h.rotation.z = a + rnd(-.015, .015); p.h.rotation.y = a * 1.6; p.b.rotation.z = -a * INCL; p.h.position.x = Math.sin(a * INCL) * p.h.position.y; /* a cabeça acompanha o corpo */ if (p.ms.length > 1) { const q = Math.floor(t / Math.PI) % p.ms.length; p.ms.forEach((m, i) => m.visible = i === q); }; return party ? Math.abs(Math.sin(t)) * .3 : 0; }
