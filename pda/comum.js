/* O que as três versões partilham: pessoas, memória neste navegador, contagem e retícula. */
export const FACES = [4, 5, 7, 9, 11, 13, 15, 17, 19, 60];
/* nomes já conhecidos, e a segunda expressão de quem tem duas fotografias */
export const NAMES = { 4: 'Adri', 5: 'Bá', 7: 'Patrão', 9: 'Megui', 11: 'Boa', 13: 'Bea', 15: 'Teresa', 17: 'Tio', 19: 'Andreia', 60: 'Laura' }, ALT = { 7: 8, 9: 10, 11: 12, 13: 14, 15: 16, 17: 18, 19: 20 };
/* escala de cada corpo, para todos medirem o mesmo do ombro aos pés */
export const CORPO = {7:.96,9:1.02,21:.968,34:1.012,23:.978,38:1.04,43:.975};
/* cabeças: [largura, parte da imagem abaixo do queixo, tamanho do corpo, desvio do pescoço em relação ao meio da imagem (centésimos), quanto a cabeça desce (ombros nus, sem pescoço)] */
export const HEAD = {7:[340,0.408,1.3,-20],8:[340,0.408,1.3,-20],47:[325,0.274,1.3,-15],45:[380,0.321,1.3,0],46:[380,0.321,1.3,0],17:[206,0.037,1.3,-15],38:[236,0.035,1.3,-3],39:[252,0.088,1.3,12],49:[276,0.136,1.3,15,.15],53:[233,0.283,1.3,9,.15],37:[290,0.35,1.3,6,.15],26:[356,0.237,1.3,-5],27:[349,0.224,1.3,-9],28:[308,0.262,1.3,0],29:[319,0.248,1.3,8],30:[287,0.28,1.3,5],31:[385,0.41,1.3,1],32:[389,0.42,1.3,3],34:[291,0.25,1.3,2],35:[281,0.272,1.3,0],36:[292,0.283,1.3,1],41:[274,0.292,1.3,-4],42:[296,0.375,1.3,-4],44:[328,0.226,1.3,0],60:[353,0.25,1.3,-20],61:[351,0.251,1.3,-5]};
/* visuais: [cara, outras expressões, corpo] */
const VISUAL = { 4: [41, [42, 44], 43], 5: [26, 27, 23], 7: [7, [8, 47], 7], 9: [45, 46, 9], 11: [28, [29, 30], 11], 13: [53, [37, 49], 21], 15: [31, 32, 15], 17: [17, [38, 39], 38], 19: [34, [35, 36], 34], 60: [60, 61, 60] };
for (const f in VISUAL) { const v = VISUAL[f]; HEAD[f] = HEAD[v[0]]; ALT[f] = v[1]; } try { localStorage.removeItem('pa2027-roupa'); } catch { /* sem armazenamento */ }
export const foto = f => VISUAL[f]?.[0] || f, corpo = f => VISUAL[f]?.[2] || f;
export const queixo = f => 1 - HEAD[f][1];
export const $ = s => document.querySelector(s);
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const wait = s => new Promise(r => setTimeout(r, calm ? Math.min(s, .05) * 1000 : s * 1000));
export const rnd = (a, b) => a + Math.random() * (b - a);
const KEY = 'pa2027-v2';
export let me = null;
try { me = JSON.parse(localStorage.getItem(KEY)); } catch { /* sem armazenamento */ } if (me && (me.name === 'Bia' || me.name === 'Andrea' || me.name === 'Catarina') && NAMES[me.face]) me.name = NAMES[me.face]; /* nomes que estavam mal escritos */
export function setMe(v) { me = v; try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* idem */ } }
export const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
/* Lisboa está em UTC no inverno */
const NY = Date.UTC(2027, 0, 1);
export function clock(fn, onMidnight) {
  let armed = Date.now() < NY - 10500;
  const f = () => { const s = Math.max(0, Math.ceil((NY - Date.now()) / 1000)), p = n => String(n).padStart(2, '0'); fn({ s, d: Math.floor(s / 86400), hms: `${p(Math.floor(s % 86400 / 3600))}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}` }); if (armed && s <= 10) { armed = false; onMidnight(); } };
  f(); setInterval(f, 250);
}
/* pessoa impressa: papel recortado + pontos de tinta */
export function halftone(img, { w = 760, pitch = 9, ink = '#000', paper = '#fff', angle = .4 } = {}) {
  const k = w / img.width, h = Math.round(img.height * k), mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [src, sx] = mk(); sx.drawImage(img, 0, 0, w, h); const d = sx.getImageData(0, 0, w, h).data;
  const [c, x] = mk(); x.fillStyle = ink; x.beginPath(); const R = Math.hypot(w, h) / 2, co = Math.cos(angle), si = Math.sin(angle);
  for (let v = -R; v < R; v += pitch) for (let u = -R; u < R; u += pitch) {
    const X = w / 2 + u * co - v * si, Y = h / 2 + u * si + v * co, i = ((Y | 0) * w + (X | 0)) * 4; if (X < 0 || Y < 0 || X >= w || Y >= h || d[i + 3] < 90) continue;
    const r = pitch * .76 * Math.sqrt(1 - d[i] / 255); if (r > .5) { x.moveTo(X + r, Y); x.arc(X, Y, r, 0, 7); }
  }
  x.fill(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = paper; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0); return c;
}
/* quem ainda não tem fotografia: figura geométrica com a inicial, em tons de cinzento */
export function figure(name) {
  const c = document.createElement('canvas'); c.width = 760; c.height = 580; const x = c.getContext('2d');
  const g = x.createLinearGradient(250, 0, 520, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, '#777'); x.fillStyle = g;
  x.beginPath(); x.arc(380, 172, 142, 0, 7); x.fill(); x.beginPath(); x.arc(380, 640, 300, Math.PI, 0); x.fill();
  x.fillStyle = '#000'; x.font = '800 190px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText([...(name || '?')][0].toUpperCase(), 380, 545); return c;
}
/* algarismos geométricos desenhados para esta página: caixa 100×130, traço 30 */
export const DIGIT = { 0: 'M15 50A35 35 0 0 1 85 50V80A35 35 0 0 1 15 80Z', 1: 'M18 15H55V130', 2: 'M15 52V50A35 35 0 0 1 85 50Q85 80 50 80A35 35 0 0 0 15 115H100', 3: 'M10 15H55A25 25 0 0 1 55 65H35M55 65A25 25 0 0 1 55 115H8', 4: 'M15 0V85H100M70 45V130', 5: 'M92 15H20V60H55A27.500 27.500 0 0 1 55 115H8', 6: 'M72 5C40 25 15 50 15 80A35 35 0 1 0 50 45C35 45 15 58 15 80', 7: 'M0 15H84C84 60 44 75 44 130', 8: 'M50 15A25 25 0 0 1 50 65A25 25 0 0 1 50 15ZM50 65A25 25 0 0 1 50 115A25 25 0 0 1 50 65Z', 9: 'M28 125C60 105 85 80 85 50A35 35 0 1 0 50 85C65 85 85 72 85 50' };
export const digits = s => `<svg viewBox="0 0 ${s.length * 112 - 12} 130" aria-hidden="true">${[...s].map((d, i) => `<g transform="translate(${i * 112} 0)"><path class="g g${i}" pathLength="1" d="${DIGIT[d]}"/></g>`).join('')}</svg>`;
/* formulário de uma linha usado em várias versões */
export function ask(box, ph, btn, max, fn) { box.innerHTML = `<form><input placeholder="${ph}" aria-label="${ph}" maxlength="${max}" autocomplete="off" required><button>${btn}</button></form>`; box.firstChild.onsubmit = e => { e.preventDefault(); const i = box.querySelector('input'), v = i.value.trim(); if (v) { i.value = ''; i.blur(); fn(v); } }; }
/* letras recortadas de revistas */
const CUT = [['#fff', '#111'], ['#111', '#fff'], ['#e8301f', '#fff'], ['#f7c600', '#111'], ['#1f45d8', '#fff'], ['#ffb9d6', '#a30d1f'], ['#0aa06a', '#fff']], FF = ['"Archivo Black",sans-serif', '"Abril Fatface",serif', '"Anton",sans-serif', '"Courier Prime",monospace', 'Georgia,serif'];
export function ransom(t, seed = 3) {
  let s = seed; const r = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647; r(); r(); let last = -1;
  const e = document.createElement('span'); e.className = 'ran'; e.setAttribute('aria-label', t); e.setAttribute('role', 'text');
  t.split(' ').forEach(w => { const g = document.createElement('span'); g.setAttribute('aria-hidden', 'true'); g.style.cssText = 'display:inline-block;white-space:nowrap;margin-right:.32em'; for (const c of w) { let k = r() * CUT.length | 0; if (k === last) k = (k + 1) % CUT.length; last = k; const i = document.createElement('i'), j = () => (r() * 9).toFixed(1) + '%', J = () => (100 - r() * 9).toFixed(1) + '%'; i.textContent = r() > .45 ? c.toUpperCase() : c; i.style.cssText = `display:inline-block;font-style:normal;font-weight:700;line-height:1;padding:.13em .17em .15em;margin:0 -.015em;background:${CUT[k][0]};color:${CUT[k][1]};font-family:${FF[r() * FF.length | 0].replace(/"/g, "'")};font-size:${(.86 + r() * .32).toFixed(2)}em;transform:rotate(${(r() * 12 - 6).toFixed(1)}deg) translateY(${(r() * .1 - .05).toFixed(2)}em);clip-path:polygon(${j()} ${j()},${J()} ${j()},${J()} ${J()},${j()} ${J()})`; g.append(i); } e.append(g); });
  e.lastChild.style.marginRight = 0; return e;
}
