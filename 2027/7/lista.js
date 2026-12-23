/* A lista: o que cada um leva. É HTML normal por cima da cena, sem animações. */
import { $, foto, FACES, NAMES, me, setMe } from '../comum.js';
const BASE = 'https://pda-2627-default-rtdb.europe-west1.firebasedatabase.app'; /* Firebase, sem barra no fim. O endereço é público: são as regras que limitam o que se escreve */
const CHAVE = 'AIzaSyCDk3jmmvTNQXZ6DMeglrnKu9s2WZ0nO7s', ADMIN = 'admin@example.com'; /* chave pública do projeto; a palavra-passe só existe no Firebase, que é quem a verifica */
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const bt = (c, x, fn) => { const b = el('button', c, x); b.type = 'button'; b.onclick = fn; return b; };
let gente = {}, ligado = null, visto = '', fila = Promise.resolve(), envios = 0, aCaminho = 0, erro = '', volta = null, passe = '';
export let aberta = false;
export const registo = f => gente['f' + f];
export const novoId = f => f ? 'f' + f : 'x' + [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');

/* ---------- servidor ---------- */
const txt = v => typeof v === 'string' ? v.slice(0, 40) : '', limpa = (id, p) => ({ id, face: id[0] === 'f' ? +id.slice(1) : 0, name: txt(p?.name) || 'Convidado', items: Object.values(p?.items || {}).map(txt).filter(Boolean) });
async function pede(corpo, apaga) {
  if (!BASE) throw new Error('sem base de dados'); const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
  try {
    const { id, ...d } = corpo || {}, r = await fetch(BASE + (corpo ? `/festa/${id}.json` : '/festa.json') + (apaga ? '?auth=' + passe : ''), { cache: 'no-store', signal: c.signal, ...(corpo && (apaga ? { method: 'DELETE' } : { method: 'PUT', body: JSON.stringify(d) })) }), j = await r.json();
    if (!r.ok) throw new Error(j?.error || 'erro'); ligado = true; if (apaga) { const g = { ...gente }; delete g[id]; return g; } return corpo ? { ...gente, [id]: limpa(id, d) } : Object.fromEntries(Object.entries(j || {}).map(([k, p]) => [k, limpa(k, p)]));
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

/* ---------- quem gere a lista: cinco toques no 2027 e a palavra-passe ---------- */
let toques = []; const dlg = $('#adm');
$('#ti').addEventListener('click', e => { if (!aberta || !CHAVE) return; toques = [...toques.filter(t => e.timeStamp - t < 3000), e.timeStamp]; if (toques.length < 5) return; toques = []; if (passe) { passe = ''; visto = ''; desenha(); } else { $('#a-e').textContent = ''; dlg.showModal(); } });
$('#a-n').onclick = () => dlg.close(); $('#a-s').onclick = () => { passe = ''; desenha(); };
dlg.addEventListener('close', () => { $('#a-p').value = ''; });
$('#a-f').onsubmit = async e => {
  e.preventDefault(); $('#a-b').disabled = true; $('#a-e').textContent = '';
  try {
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + CHAVE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ADMIN, password: $('#a-p').value, returnSecureToken: true }) }), j = await r.json();
    if (r.ok && j.idToken) { passe = j.idToken; visto = ''; dlg.close(); desenha(); } else $('#a-e').textContent = /TOO_MANY/.test(j.error?.message) ? 'Demasiadas tentativas. Espera um pouco.' : /PASSWORD|CREDENTIALS|EMAIL_NOT/.test(j.error?.message) ? 'Palavra-passe errada.' : 'O Firebase recusou a entrada.';
  } catch { $('#a-e').textContent = 'Sem ligação. Tenta outra vez.'; } finally { $('#a-b').disabled = false; }
};
/* muda ou apaga outra pessoa; espera pela resposta antes de mostrar */
function gere(p, muda) {
  envios++; aCaminho++;
  fila = fila.then(async () => { try { gente = await pede(muda ? { id: p.id, name: p.name, items: p.items, ...muda } : { id: p.id }, !muda); erro = ''; } catch (e) { if (!muda && ligado) passe = ''; erro = !muda && ligado ? 'Não consegui apagar. Entra outra vez com a palavra-passe.' : 'Não consegui guardar essa alteração.'; } finally { aCaminho--; visto = ''; desenha(); } });
}
const pergunta = (t, v = '') => (prompt(t, v) || '').trim().replace(/\s+/g, ' ').slice(0, 40), nomeDe = p => p.name && p.name !== 'Convidado' ? p.name : pergunta('Como se chama esta pessoa?');
function acoes(p) {
  const c = el('div', 'cs');
  c.append(...p.items.map((t, k) => { const s = el('span', 'ed'), a = bt('', t, () => { const v = pergunta('Mudar para:', t); if (v && v !== t) gere(p, { items: p.items.map((x, i) => i === k ? v : x) }); }), x = bt('', '×', () => gere(p, { items: p.items.filter((_, i) => i !== k) })); a.setAttribute('aria-label', `Editar ${t} de ${p.name}`); x.setAttribute('aria-label', `Tirar ${t} a ${p.name}`); s.append(a, x); return s; }));
  c.append(bt('ac', '+ Juntar', () => { const name = nomeDe(p); if (!name) return; const v = pergunta('O que leva ' + name + '?'); if (v) gere(p, { name, items: [...p.items, v].slice(0, 20) }); }));
  if (gente[p.id]) c.append(bt('ac', 'Mudar nome', () => { const name = pergunta('Novo nome:', p.name); if (name && name !== p.name) gere(p, { name }); }), bt('ac ap', 'Apagar', () => { if (confirm(`Apagar ${p.name} e tudo o que leva?`)) gere(p); }));
  return c;
}

/* ---------- desenho ---------- */
const caras = new Map(); /* as imagens são sempre as mesmas, para não piscarem quando a lista muda */
const cara = (p, onde = '') => { if (!FACES.includes(p.face)) return el('span', 'cara ini', [...p.name][0].toUpperCase()); const k = p.face + onde; let i = caras.get(k); if (!i) { i = el('img', 'cara'); i.src = `../gente/${foto(p.face)}-m.webp`; caras.set(k, i); } i.alt = p.name || 'Convidado'; return i; };
function desenha() {
  if (!aberta || !me) return;
  const todos = { ...Object.fromEntries(FACES.map(f => ['f' + f, { id: 'f' + f, face: f, name: NAMES[f] || '', items: [] }])), ...gente }; delete todos[me.id];
  const outros = Object.values(todos), aviso = erro || (ligado === false ? 'Sem ligação à lista. O que escreveres fica guardado aqui e é enviado quando a ligação voltar.' : ''), marca = JSON.stringify([outros, me, aviso, !!passe]);
  if (marca === visto) return; visto = marca;
  $('#l-n').textContent = 'Olá, ' + me.name; $('#l-c').replaceChildren(cara(me, 'topo')); $('#l-a').textContent = aviso; $('#l-a').hidden = !aviso; $('#a-m').hidden = !passe;
  const linha = (p, eu) => {
    const li = el('li', eu ? 'eu' : ''), d = el('div'), n = el('b', '', eu ? 'Tu' : p.name || 'Convidado'), c = !eu && passe ? acoes(p) : el('div', 'cs');
    if (eu || !passe) c.append(...p.items.map(t => { if (!eu) return el('span', '', t); const b = bt('', t, () => { me.items = me.items.filter(x => x !== t); envia(); $('#l-i').focus({ preventScroll: true }); }); b.setAttribute('aria-label', 'Tirar ' + t); b.append(el('i', '', '×')); return b; }));
    if (eu && !p.items.length) c.append(el('em', '', 'Ainda não disseste o que levas.')); d.append(n, c); li.append(cara(p), d); return li;
  };
  const grupo = (t, l) => { if (!l.length) return []; const li = el('li', 'gr'), d = el('div'), h = el('div', 'hs'); h.append(...l.map(p => cara(p))); d.append(el('b', '', t), h); li.append(d); return [li]; };
  $('#l-l').replaceChildren(...outros.filter(p => passe || p.items.length).map(p => linha(p)), linha(me, true), ...grupo('Ainda não disseram', outros.filter(p => !passe && !p.items.length)));
}
$('#l-f').onsubmit = e => { e.preventDefault(); const i = $('#l-i'), v = i.value.trim().replace(/\s+/g, ' '); if (!v) return; i.value = ''; if (!me.items.includes(v)) me.items = [...me.items, v].slice(0, 20); envia(); $('#l-l .eu').scrollIntoView({ block: 'nearest' }); };
export function abre(aoSair, aoTrocar) {
  me.id ||= novoId(me.face); setMe(me); aberta = true; visto = ''; volta = document.activeElement; $('#lista').hidden = false; $('#l-r').scrollTop = 0; $('#foot').inert = true;
  const s = $('#l-s'); if (!s.src) s.src = s.dataset.src; $('#l-x').onclick = () => { fecha(); aoSair(); }; $('#l-t').onclick = () => { fecha(); aoTrocar(); }; desenha(); $('#l-n').focus({ preventScroll: true }); carrega();
}
export function fecha() { if (!aberta) return; aberta = false; $('#lista').hidden = true; if (dlg.open) dlg.close(); $('#foot').inert = false; volta?.isConnected && volta.focus?.({ preventScroll: true }); }
carrega();
