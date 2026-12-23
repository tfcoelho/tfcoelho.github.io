/* A lista: o que cada um leva. É HTML normal por cima da cena, sem animações. */
import { $, foto, queixo, HEAD, FACES, NAMES, me, setMe } from './comum.js';
const BASE = 'https://pda-2627-default-rtdb.europe-west1.firebasedatabase.app'; /* Firebase, sem barra no fim. O endereço é público: são as regras que limitam o que se escreve */
const APAGADO = '(apagado)'; /* apagar é gravar este nome: as regras do Firebase não deixam remover, e quem o tem não aparece na lista */
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const bt = (c, x, fn) => { const b = el('button', c, x); b.type = 'button'; b.onclick = fn; return b; };
let gente = {}, ligado = null, visto = '', fila = Promise.resolve(), envios = 0, aCaminho = 0, erro = '', volta = null, gerir = false;
export let aberta = false;
export const registo = f => gente['f' + f];
export const novoId = f => f ? 'f' + f : 'x' + [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');

/* ---------- servidor ---------- */
const txt = v => typeof v === 'string' ? v.slice(0, 40) : '', limpa = (id, p) => ({ id, face: id[0] === 'f' ? +id.slice(1) : 0, name: txt(p?.name) || 'Convidado', items: Object.values(p?.items || {}).map(txt).filter(Boolean) });
const vivos = g => Object.fromEntries(Object.entries(g).filter(([, p]) => p.name !== APAGADO));
async function pede(corpo) {
  if (!BASE) throw new Error('sem base de dados'); const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
  try {
    const { id, ...d } = corpo || {}, r = await fetch(BASE + (corpo ? `/festa/${id}.json` : '/festa.json'), { cache: 'no-store', signal: c.signal, ...(corpo && { method: 'PUT', body: JSON.stringify(d) }) }), j = await r.json();
    if (!r.ok) throw new Error(j?.error || 'erro'); ligado = true; return vivos(corpo ? { ...gente, [id]: limpa(id, d) } : Object.fromEntries(Object.entries(j || {}).map(([k, p]) => [k, limpa(k, p)])));
  } finally { clearTimeout(t); }
}
export async function carrega() {
  if (aCaminho) return; const n = envios; /* uma leitura antiga nunca apaga o que se acabou de escrever */ try { const g = await pede(); if (n !== envios) return; gente = g; } catch { if (n !== envios) return; ligado = false; desenha(); return; }
  if (me) { const r = gente[me.id]; if (me.por) { if (r) { me.items = [...new Set([...r.items, ...me.items])]; } envia(); } else if (r) setMe({ ...me, name: r.name, items: r.items, ok: true }); else if (me.ok) setMe({ ...me, items: [], ok: false }); /* foi apagado por quem gere a lista */ else if (me.items.length) envia(); }
  desenha();
}
function envia() {
  me.por = true; setMe(me); desenha(); envios++; aCaminho++;
  fila = fila.then(async () => { try { if (!me?.por) return; const eu = me, c = { id: me.id, name: me.name, items: me.items }, s = JSON.stringify(c); try { gente = await pede(c); erro = ''; if (me === eu && s === JSON.stringify({ id: me.id, name: me.name, items: me.items })) { delete me.por; me.ok = true; setMe(me); } } catch { erro = ligado ? 'Não consegui guardar. Volto a tentar daqui a pouco.' : ''; } } finally { aCaminho--; desenha(); } });
}
setInterval(() => { if (aberta && !document.hidden) carrega(); }, 8000);
document.addEventListener('visibilitychange', () => { if (aberta && !document.hidden) carrega(); });

/* ---------- gerir a lista: cinco toques no 2027 ligam e desligam ---------- */
let toques = []; const modo = v => { gerir = v; visto = ''; desenha(); };
$('#ti').addEventListener('click', e => { if (!aberta) return; toques = [...toques.filter(t => e.timeStamp - t < 3000), e.timeStamp]; if (toques.length < 5) return; toques = []; modo(!gerir); if (gerir) $('#l-r').scrollTop = 0; });
$('#a-s').onclick = () => modo(false);
/* muda ou apaga outra pessoa; espera pela resposta antes de mostrar */
function gere(p, muda) {
  envios++; aCaminho++;
  fila = fila.then(async () => { try { gente = await pede({ id: p.id, name: p.name, items: p.items, ...muda }); erro = ''; } catch { erro = 'Não consegui guardar essa alteração.'; } finally { aCaminho--; visto = ''; desenha(); } });
}
const pergunta = (t, v = '') => (prompt(t, v) || '').trim().replace(/\s+/g, ' ').slice(0, 40), nomeDe = p => p.name && p.name !== 'Convidado' ? p.name : pergunta('Como se chama esta pessoa?');
function acoes(p) {
  const c = el('div', 'cs');
  c.append(...p.items.map((t, k) => { const s = el('span', 'ed'), a = bt('', t, () => { const v = pergunta('Mudar para:', t); if (v && v !== t) gere(p, { items: p.items.map((x, i) => i === k ? v : x) }); }), x = bt('', '×', () => gere(p, { items: p.items.filter((_, i) => i !== k) })); a.setAttribute('aria-label', `Editar ${t} de ${p.name}`); x.setAttribute('aria-label', `Tirar ${t} a ${p.name}`); s.append(a, x); return s; }));
  c.append(bt('ac', '+ Juntar', () => { const name = nomeDe(p); if (!name) return; const v = pergunta('O que leva ' + name + '?'); if (v) gere(p, { name, items: [...p.items, v].slice(0, 20) }); }));
  if (gente[p.id]) c.append(bt('ac', 'Mudar nome', () => { const name = pergunta('Novo nome:', p.name); if (name && name !== p.name) gere(p, { name }); }), bt('ac ap', 'Apagar', () => { if (confirm(`Apagar ${p.name} e tudo o que leva?`)) gere(p, { name: APAGADO, items: [] }); }));
  return c;
}

/* ---------- desenho ---------- */
const caras = new Map(); /* as imagens são sempre as mesmas, para não piscarem quando a lista muda */
const cara = (p, onde = '') => { if (!FACES.includes(p.face)) { const s = el('span', 'cara ini'); s.append(el('i', '', [...p.name][0].toUpperCase())); return s; } const k = p.face + onde; let i = caras.get(k); if (!i) { const g = el('img'); g.src = `gente/${foto(p.face)}-r.webp`; g.style.cssText = `--w:${HEAD[p.face][0]};--q:${queixo(p.face)}`; i = el('span', 'cara'); i.append(g); caras.set(k, i); } i.firstChild.alt = p.name || 'Convidado'; return i; };
function desenha() {
  if (!aberta || !me) return;
  const todos = { ...Object.fromEntries(FACES.map(f => ['f' + f, { id: 'f' + f, face: f, name: NAMES[f] || '', items: [] }])), ...gente }; delete todos[me.id];
  const outros = Object.values(todos), aviso = erro || (ligado === false ? 'Sem ligação à lista. O que escreveres fica guardado aqui e é enviado quando a ligação voltar.' : ''), marca = JSON.stringify([outros, me, aviso, !!gerir]);
  if (marca === visto) return; visto = marca;
  $('#l-n').textContent = 'Olá, ' + me.name; $('#l-c').replaceChildren(cara(me, 'topo')); $('#l-a').textContent = aviso; $('#l-a').hidden = !aviso; $('#a-m').hidden = !gerir;
  $('#l-q').replaceChildren(...me.items.length ? me.items.map(t => { const b = bt('', t, () => { me.items = me.items.filter(x => x !== t); envia(); $('#l-i').focus({ preventScroll: true }); }); b.setAttribute('aria-label', 'Tirar ' + t); b.append(el('i', '', '×')); return b; }) : [el('em', '', 'Ainda não disseste o que levas.')]);
  const linha = p => {
    const li = el('li'), d = el('div'), c = gerir ? acoes(p) : el('div', 'cs'); if (!gerir) c.append(...p.items.map(t => el('span', '', t))); d.append(el('b', '', p.name || 'Convidado'), c); li.append(cara(p), d); return li;
  };
  const grupo = (t, l) => { if (!l.length) return []; const li = el('li', 'gr'), d = el('div'), h = el('div', 'hs'); h.append(...l.map(p => cara(p))); d.append(el('b', '', t), h); li.append(d); return [li]; };
  $('#l-l').replaceChildren(...outros.filter(p => gerir || p.items.length).map(p => linha(p)), ...grupo('Ainda não disseram', outros.filter(p => !gerir && !p.items.length)));
}
$('#l-f').onsubmit = e => { e.preventDefault(); const i = $('#l-i'), v = i.value.trim().replace(/\s+/g, ' '); if (!v) return; i.value = ''; if (!me.items.includes(v)) me.items = [...me.items, v].slice(0, 20); envia(); $('#l-o').scrollIntoView({ block: 'nearest' }); };
export function abre(aoSair, aoTrocar) {
  me.id ||= novoId(me.face); setMe(me); aberta = true; visto = ''; volta = document.activeElement; $('#lista').hidden = false; $('#l-r').scrollTop = 0; $('#foot').inert = true;
  const s = $('#l-s'); if (!s.src) s.src = s.dataset.src; $('#l-x').onclick = () => { fecha(); aoSair(); }; $('#l-t').onclick = () => { fecha(); aoTrocar(); }; desenha(); $('#l-n').focus({ preventScroll: true }); carrega();
}
export function fecha() { if (!aberta) return; aberta = false; $('#lista').hidden = true; $('#foot').inert = false; volta?.isConnected && volta.focus?.({ preventScroll: true }); }
carrega();
