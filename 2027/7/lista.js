/* A lista: o que cada um leva. É HTML normal por cima da cena, sem animações. */
import { $, foto, FACES, NAMES, me, setMe } from '../comum.js';
const BASE = 'https://pda-2627-default-rtdb.europe-west1.firebasedatabase.app'; /* Firebase, sem barra no fim. O endereço é público: são as regras que limitam o que se escreve */
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const bt = (c, x, fn) => { const b = el('button', c, x); b.type = 'button'; b.onclick = fn; return b; };
let gente = {}, ligado = null, visto = '', fila = Promise.resolve(), envios = 0, aCaminho = 0, erro = '', volta = null;
export let aberta = false;
export const registo = f => gente['f' + f];
export const novoId = f => f ? 'f' + f : 'x' + [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');

/* ---------- servidor ---------- */
const txt = v => typeof v === 'string' ? v.slice(0, 40) : '', limpa = (id, p) => ({ id, face: id[0] === 'f' ? +id.slice(1) : 0, name: txt(p?.name) || 'Convidado', items: Object.values(p?.items || {}).map(txt).filter(Boolean) });
async function pede(corpo) {
  if (!BASE) throw new Error('sem base de dados'); const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
  try {
    const { id, ...d } = corpo || {}, r = await fetch(BASE + (corpo ? `/festa/${id}.json` : '/festa.json'), { cache: 'no-store', signal: c.signal, ...(corpo && { method: 'PUT', body: JSON.stringify(d) }) }), j = await r.json();
    if (!r.ok) throw new Error(j?.error || 'erro'); ligado = true; return corpo ? { ...gente, [id]: limpa(id, d) } : Object.fromEntries(Object.entries(j || {}).map(([k, p]) => [k, limpa(k, p)]));
  } finally { clearTimeout(t); }
}
export async function carrega() {
  if (aCaminho) return; const n = envios; /* uma leitura antiga nunca apaga o que se acabou de escrever */ try { const g = await pede(); if (n !== envios) return; gente = g; } catch { if (n !== envios) return; ligado = false; desenha(); return; }
  if (me) { const r = gente[me.id]; if (me.por) { if (r) { me.items = [...new Set([...r.items, ...me.items])]; } envia(); } else if (r) setMe({ ...me, name: r.name, items: r.items }); else if (me.items.length) envia(); }
  desenha();
}
function envia() {
  me.por = true; setMe(me); desenha(); envios++; aCaminho++;
  fila = fila.then(async () => { try { if (!me?.por) return; const eu = me, c = { id: me.id, name: me.name, items: me.items }, s = JSON.stringify(c); try { gente = await pede(c); erro = ''; if (me === eu && s === JSON.stringify({ id: me.id, name: me.name, items: me.items })) { delete me.por; setMe(me); } } catch { erro = ligado ? 'Não consegui guardar. Volto a tentar daqui a pouco.' : ''; } } finally { aCaminho--; desenha(); } });
}
setInterval(() => { if (aberta && !document.hidden) carrega(); }, 8000);
document.addEventListener('visibilitychange', () => { if (aberta && !document.hidden) carrega(); });

/* ---------- desenho ---------- */
const caras = new Map(); /* as imagens são sempre as mesmas, para não piscarem quando a lista muda */
const cara = (p, onde = '') => { if (!FACES.includes(p.face)) return el('span', 'cara ini', [...p.name][0].toUpperCase()); const k = p.face + onde; let i = caras.get(k); if (!i) { i = el('img', 'cara'); i.src = `../gente/${foto(p.face)}-r.webp`; caras.set(k, i); } i.alt = p.name || 'Convidado'; return i; };
function desenha() {
  if (!aberta || !me) return;
  const todos = { ...Object.fromEntries(FACES.map(f => ['f' + f, { id: 'f' + f, face: f, name: NAMES[f] || '', items: [] }])), ...gente }; delete todos[me.id];
  const outros = Object.values(todos), aviso = erro || (ligado === false ? 'Sem ligação à lista. O que escreveres fica guardado aqui e é enviado quando a ligação voltar.' : ''), marca = JSON.stringify([outros, me, aviso]);
  if (marca === visto) return; visto = marca;
  $('#l-n').textContent = 'Olá, ' + me.name; $('#l-c').replaceChildren(cara(me, 'topo')); $('#l-a').textContent = aviso; $('#l-a').hidden = !aviso;
  const linha = (p, eu) => {
    const li = el('li', eu ? 'eu' : ''), d = el('div'), n = el('b', '', eu ? 'Tu' : p.name || 'Convidado'), c = el('div', 'cs');
    c.append(...p.items.map(t => { if (!eu) return el('span', '', t); const b = bt('', t, () => { me.items = me.items.filter(x => x !== t); envia(); $('#l-i').focus({ preventScroll: true }); }); b.setAttribute('aria-label', 'Tirar ' + t); b.append(el('i', '', '×')); return b; }));
    if (!p.items.length) c.append(el('em', '', 'Ainda não disseste o que levas.')); d.append(n, c); li.append(cara(p), d); return li;
  };
  const grupo = (t, l) => { if (!l.length) return []; const li = el('li', 'gr'), d = el('div'), h = el('div', 'hs'); h.append(...l.map(p => cara(p))); d.append(el('b', '', t), h); li.append(d); return [li]; };
  $('#l-l').replaceChildren(...outros.filter(p => p.items.length).map(p => linha(p)), linha(me, true), ...grupo('Ainda não disseram', outros.filter(p => !p.items.length)));
}
$('#l-f').onsubmit = e => { e.preventDefault(); const i = $('#l-i'), v = i.value.trim().replace(/\s+/g, ' '); if (!v) return; i.value = ''; if (!me.items.includes(v)) me.items = [...me.items, v].slice(0, 20); envia(); $('#l-l .eu').scrollIntoView({ block: 'nearest' }); };
export function abre(aoSair, aoTrocar) {
  me.id ||= novoId(me.face); setMe(me); aberta = true; visto = ''; volta = document.activeElement; $('#lista').hidden = false; $('#l-r').scrollTop = 0; $('#foot').inert = true;
  const s = $('#l-s'); if (!s.src) s.src = s.dataset.src; $('#l-x').onclick = () => { fecha(); aoSair(); }; $('#l-t').onclick = () => { fecha(); aoTrocar(); }; desenha(); $('#l-n').focus({ preventScroll: true }); carrega();
}
export function fecha() { if (!aberta) return; aberta = false; $('#lista').hidden = true; $('#foot').inert = false; volta?.isConnected && volta.focus?.({ preventScroll: true }); }
carrega();
