// Beanies v3: the page. It asks for decisions, hands them to the engine and shows what happened.
// With a friend, both browsers run the same game from the same seed and only send their decisions.
import { RULES, CARDS, GOLD, VERSION, I, K, A, FAIR, SIZE, create, apply, options, code, decode, points, openPoints, has, hatsOf, woolOf, flockOf, cardsOf, standing } from './engine.js';
import { W0, choose, learner, tradeGain } from './bots.js';
import { analyse } from './analysis.js';
import { saveGame, retry } from './db.js';
import { Board, LANDS, PLAYERS, beanie, ball, ICON } from './board.js';

const $ = (q) => document.querySelector(q), T = CARDS.length;
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wool = (c) => `<svg class="i" viewBox="-.5 -.5 1 1" role="img" aria-label="${LANDS[c].name} wool">${ball(c)}</svg>`;
const hat = (c) => `<svg class="i" viewBox="-.95 -1.2 1.9 1.8" role="img" aria-label="${LANDS[c].name} hat">${beanie(LANDS[c].hex, LANDS[c].deep)}</svg>`;
const goldHat = (g) => `<svg viewBox="-1.05 -1.25 2.1 1.9" aria-hidden="true">${beanie('#e8b931', '#7a5a05', true)}<g transform="translate(0 -.3) scale(.62)" fill="#5d4300">${GOLD_ICON[g]}</g></svg>`;
const GOLD_ICON = [
  '<path d="M0-.55L.16-.16 .55-.16 .24 .08 .35 .5 0 .25-.35 .5-.24 .08-.55-.16-.16-.16Z"/>', '<path d="M0-.5L.5-.05H.36V.45H-.36V-.05H-.5Z"/>',
  '<circle cx="-.2" r=".28"/><circle cx=".2" r=".28"/><circle cy="-.2" r=".28"/><path d="M-.25 .2v.35M.25 .2v.35" stroke="#5d4300" stroke-width=".13"/>', ICON.paw, '<path d="M-.5-.2H.2V-.45L.55-.08 .2 .25V.05H-.5ZM.5 .2"/><path d="M.5 .3H-.2V.12L-.5 .4-.2 .62V.48H.5Z"/>',
];
const land = (l) => `<b style="color:${LANDS[l].deep}">${LANDS[l].name}</b>`;
const CARD = {
  wolf: ['Wolf', 'Put your figure on a raid spot, even a taken one, and steal 2 wool at random from a player with sheep there. Its guard is safe.'],
  spring: ['Spring', 'One land\'s wool grows to 3.'], dye: ['Dye', 'Turn all your wool of one colour into another colour.'], lamb: ['Lamb', 'Add a sheep for free.'],
  winter: ['Winter', 'Name a colour. Everyone who has it gives you 1 wool of it.'], adamastor: ['Adamastor', 'Take a hat from a player who has more hats than you.'],
  hidden: ['Hidden beanie', '1 point. It stays secret until you win.'], shield: ['Shield', 'When a card is used against you, cancel it for you.'], metoo: ['Me too', 'When someone else shears, take as much wool as they did.'],
};
const GOLDS = [
  ['The Explorer', 'One hat of each colour', (s, p) => [0, 1, 2, 3, 4].filter((c) => s[I.hats + p * 5 + c]).length, () => 5],
  ['The Local', `${RULES.localNeed} hats of one colour`, (s, p) => Math.max(...[0, 1, 2, 3, 4].map((c) => s[I.hats + p * 5 + c])), () => RULES.localNeed],
  ['The Shepherd', `Most sheep, at least ${RULES.flockMin}`, (s, p) => flockOf(s, p), () => RULES.flockMin],
  ['The Raider', `Most raids, at least ${RULES.raidMin}`, (s, p) => s[I.raids + p], () => RULES.raidMin],
  ['The Merchant', `Most trades, at least ${RULES.dealMin}`, (s, p) => s[I.deals + p], () => RULES.dealMin],
];

let R = RULES, s = null, names = [], bots = [], me = null, session = 0, speed = 1, net = null, sync = null, mode = 'solo', moves = [], game = null;
const board = new Board($('#board')), shown = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms / speed));
const nm = (p) => (p === me ? 'You' : esc(names[p]));
const chip = (p) => `<span class="chip" style="background:${PLAYERS[p].hex};color:${PLAYERS[p].ink}">${esc(names[p][0])}</span>`;
const who = (p) => `${chip(p)} <b>${nm(p)}</b>`;
const vb = (p, v) => (p === me ? v : `${v}${/(s|sh|ch|o)$/.test(v) ? 'es' : /[^aeiou]y$/.test(v) ? '' : 's'}`.replace(/([^aeiou])y$/, '$1ies'));
const their = (p) => (p === me ? 'your' : 'their');

// ------------------------------------------------------------------ drawing

let pick = null, notes = {};
function render(st = s, glow = -1) {
  board.draw(st, names, { pick, notes, glow });
  $('#round').textContent = `Round ${st[I.round]}`;
  const n = st[I.n];
  $('#golds').innerHTML = GOLDS.map(([name, how, count, min], g) => {
    const h = st[I.gold + g], mine = me == null ? '' : ` · you: ${count(st, me)}`;
    return `<div class="gold">${goldHat(g)}<span><b>${name}</b> <span>${how}<i>${mine}</i></span></span><span class="to">${h >= 0 ? `${chip(h)} ` : ''}${R.gold[g]} pts</span></div>`;
  }).join('');
  $('#players').innerHTML = Array.from({ length: n }, (_, i) => (me == null ? i : (me + i) % n)).map((p) => {
    const cells = LANDS.map((L, c) => {
      const h = st[I.hats + p * 5 + c], w = st[I.wool + p * 5 + c], key = `${p}/${c}`, now = `${h}/${w}`, up = shown.has(key) && shown.get(key) !== now; shown.set(key, now);
      return `<div class="cell ${up ? 'up' : ''} ${h || w ? '' : 'zero'}" title="${L.name}: ${h} hats, ${w} wool">${h ? `<span class="h">${hat(c)}${h > 1 ? h : ''}</span>` : ''}${wool(c)}${w}</div>`;
    }).join('');
    const pts = p === me ? points(st, p, R) : openPoints(st, p, R), nc = cardsOf(st, p);
    return `<div class="player ${p === st[I.cur] ? 'now' : ''}"><div class="top">${chip(p)}<b>${nm(p)}</b><span class="info">${nc} card${nc === 1 ? '' : 's'} · ${flockOf(st, p)} sheep</span><span class="pts" title="points">${pts}<small>/${R.target}</small></span></div><div class="cells">${cells}</div></div>`;
  }).join('');
  renderHand(st);
}
let live = null; // cards you can play right now: name -> action
function renderHand(st) {
  if (me == null) { $('#hand-wrap').hidden = true; return; }
  $('#hand-wrap').hidden = false;
  const list = []; for (let t = 0; t < T; t++) for (let i = 0; i < st[I.cards + me * T + t]; i++) list.push(t);
  $('#hand').innerHTML = list.length ? list.map((t) => { const [a, b] = CARD[CARDS[t]], on = live && live[t]; return `<button class="card ${on ? 'live' : ''}" data-card="${t}" ${on ? '' : 'disabled'}><b>${a}</b>${b}</button>`; }).join('') : '<p>None yet. Roll a 6 or draw some.</p>';
  for (const b of $('#hand').querySelectorAll('.live')) b.onclick = () => live[+b.dataset.card]();
}
const banner = (h) => { $('#banner').innerHTML = `<span>${h}</span>`; };
function log(h, cls = '') { const li = document.createElement('li'); li.className = cls; li.innerHTML = h; $('#log').append(li); $('#log').scrollTop = 1e6; }
function float(k, h) { const p = board.screenOf(k), e = document.createElement('div'); e.className = 'float'; e.innerHTML = h; e.style.left = `${p.x}px`; e.style.top = `${p.y}px`; e.style.animationDuration = `${Math.max(0.5, 1.9 / speed)}s`; document.body.append(e); setTimeout(() => e.remove(), 1900 / speed); }
function ask(text, buttons = []) { // buttons: {label, note, cls, off, go}
  $('#prompt').innerHTML = text; const box = $('#choices'); box.innerHTML = '';
  for (const b of buttons) { const e = document.createElement('button'); e.className = `act ${b.cls || ''}`; e.disabled = !!b.off; e.innerHTML = `<span>${b.label}</span>${b.note ? `<small>${b.note}</small>` : ''}`; e.onclick = b.go; if (b.id) e.dataset.act = b.id; box.append(e); }
  return box;
}

// ------------------------------------------------------------------ what happened

const DIE = (d) => (d < 6 ? `<svg viewBox="-.5 -.5 1 1">${ball(d - 1)}</svg>${LANDS[d - 1].name}` : '<svg viewBox="0 0 10 12"><rect x="1" y=".5" width="8" height="11" rx="1.4" fill="#c8402f"/><circle cx="5" cy="6" r="2" fill="#fff"/></svg>card');
async function show(type, d, st) {
  const p = d.p, say = (h, ms = 900, cls = '') => { banner(h); log(h, cls || (p === me ? 'me' : '')); return sleep(ms); };
  switch (type) {
    case 'turn': if (p === st[I.first]) log(`Round ${d.round}`, 'r'); render(st); break;
    case 'roll': { const x = d.dice.filter((v) => v < 6).map((v) => land(v - 1)), six = d.dice.length - x.length; render(st);
      $('#dice').hidden = false; $('#dice').innerHTML = d.dice.map((v) => `<div class="die">${DIE(v)}</div>`).join('');
      await say(`${who(p)} ${vb(p, 'roll')}: ${x.length ? `wool grows in ${x.join(' and ')}` : 'no wool grows'}${six ? `, and ${six === 1 ? 'a 6 is a free card' : 'two 6s are two free cards'}` : ''}.`, 1300); break; }
    case 'grow': render(st, d.l); await sleep(250); break;
    case 'sheep': render(st); if (d.setup) await say(`${who(p)} ${vb(p, 'put')} a sheep in ${land(d.l)}.`, 550); else await say(`${who(p)} ${vb(p, 'add')} a sheep in ${land(d.l)}.`, 900); break;
    case 'pay': render(st); break;
    case 'shear': { const got = d.got.map((g, q) => [g, q]).filter((x) => x[0]); render(st, d.l);
      float(d.l, got.map(([g, q]) => `${chip(q)} +${g}`).join('&ensp;') || 'nothing');
      await say(`${who(p)} ${vb(p, 'shear')} ${land(d.l)}. ${got.map(([g, q]) => `${nm(q)} ${g}`).join(', ')} wool.${d.raider >= 0 ? ` ${nm(d.raider)} raided ${d.loot} of it.` : ''}`, 2000, d.got[me] ? 'me' : ''); break; }
    case 'knit': render(st); await say(`${who(p)} ${vb(p, 'knit')} a ${land(d.c)} hat ${hat(d.c)}`, 1300); break;
    case 'pawn': render(st); await say(`${who(p)} ${vb(p, 'go')} ${d.spot === FAIR ? 'to the fair' : `to ${d.spot < 5 ? 'guard' : 'raid'} ${land(d.spot % 5)}`}.`, 1000); break;
    case 'kicked': await say(`The wolf chases ${who(p)} off the raid spot in ${land(d.l)}.`, 900); break;
    case 'draw': render(st); await say(p === me ? `You draw <b>${CARD[CARDS[d.t]][0]}</b>.` : `${who(p)} ${vb(p, 'draw')} a card.`, 600); break;
    case 'card': render(st); await say(`${who(p)} ${vb(p, 'play')} <b>${CARD[CARDS[d.t]][0]}</b>${d.t === 1 || d.t === 3 || d.t === 0 ? ` in ${land(d.x)}` : d.t === 4 ? `: everyone with ${land(d.x)} wool gives 1` : d.t === 2 ? `: ${land(d.x)} wool becomes ${land(d.y)}` : d.t === 5 ? ` on ${nm(d.x)}` : ''}.`, 1600); break;
    case 'stolen': render(st); if (d.took.length) await say(`${who(p)} ${vb(p, 'take')} ${d.took.map(wool).join(' ')} from ${who(d.q)}.`, 1100, d.q === me ? 'me' : ''); break;
    case 'hatstolen': render(st); await say(`${who(p)} ${vb(p, 'take')} a hat ${hat(d.c)} from ${who(d.q)}!`, 1800, d.q === me ? 'me' : ''); break;
    case 'shield': render(st); await say(`${who(p)} ${vb(p, 'play')} a <b>Shield</b>: it does nothing to ${p === me ? 'you' : 'them'}.`, 1500); break;
    case 'metoo': render(st); float(d.l, `${chip(p)} +${d.g}`); await say(`${who(p)} ${vb(p, 'play')} <b>Me too</b> and ${vb(p, 'take')} ${d.g} ${wool(d.l)} as well.`, 1600); break;
    case 'offer': if (p !== me && d.q !== me) await say(`${who(p)} ${vb(p, 'offer')} ${who(d.q)} ${wool(d.give)} for ${wool(d.get)}.`, 900); break;
    case 'trade': render(st); await say(`${who(p)} ${vb(p, 'trade')} ${wool(d.give)} for ${wool(d.get)} with ${who(d.q)}.`, 1100, d.q === me ? 'me' : ''); break;
    case 'refused': await say(`${who(d.q)} ${vb(d.q, 'say')} no to ${wool(d.give)} for ${wool(d.get)}.`, 900); break;
    case 'fair': render(st); await say(`${who(p)} ${vb(p, 'swap')} ${wool(d.give)} for ${wool(d.get)} at the fair.`, 900); break;
    case 'gold': render(st); await say(`<b>${who(p)} ${vb(p, 'become')} ${GOLDS[d.g][0]}: ${R.gold[d.g]} points${d.from >= 0 ? `, taken from ${nm(d.from)}` : ''}!</b>`, 2000); break;
    case 'toomuch': await say(`${who(p)} ${vb(p, 'hold')} more than ${R.woolLimit} wool and must drop ${d.extra}.`, 800); break;
    case 'discard': render(st); await say(`${who(p)} ${vb(p, 'hold')} more than ${R.handLimit} cards and ${vb(p, 'lose')} ${p === me ? CARD[CARDS[d.t]][0] : 'one'}.`, 900); break;
    case 'win': render(st); showEnd(st, d); break;
  }
}

// ------------------------------------------------------------------ your decisions

// Copies the position and shears it, to show who would get what
function preview(l) { const t = s.slice(); let got = null; apply(t, code(A.SHEAR, l), R, (k, d) => { if (k === 'shear') got = d.got; }); return got; }
function clearPick() { pick = null; notes = {}; live = null; board.onPick = null; }

function human() {
  const kind = s[I.kind], p = s[I.who], os = options(s, R);
  return new Promise((resolve) => {
    const done = (o) => { clearPick(); render(); ask(''); resolve(o); };
    const pickLand = (text, ids, go, back) => { pick = { kind: 'land', ids }; board.onPick = (l) => go(l); render(); ask(text, [...ids.map((l) => ({ label: `${wool(l)} ${LANDS[l].name}`, note: notes[l] || '', go: () => go(l) })), ...(back ? [{ label: 'Back', cls: 'quiet', go: back }] : [])]); };
    if (kind === K.SETUP) {
      banner('Where will your sheep graze?');
      return pickLand('<b>Place a sheep.</b> Choose a land here or on the board. A land others share gets shorn more often, but it also draws raiders.', os, done);
    }
    if (kind === K.PAY) {
      const why = s[I.x + 1] === -2 ? `You hold too much wool. Drop ${s[I.x]}.` : `Pay ${s[I.x]} more wool. Which colour?`;
      const box = ask(`<b>${why}</b>`); box.innerHTML = `<div class="balls">${os.map((c) => `<button data-pay="${c}" aria-label="${LANDS[c].name}">${`<svg viewBox="-.5 -.5 1 1">${ball(c)}</svg>`}</button>`).join('')}</div>`;
      for (const b of box.querySelectorAll('[data-pay]')) b.onclick = () => done(+b.dataset.pay); return;
    }
    if (kind === K.SHIELD) return ask(`<b>${nm(s[I.cur])} ${vb(s[I.cur], 'play')} ${CARD[CARDS[s[I.x + 5]]][0]} on you.</b> Use your Shield?`, [{ label: 'Use the Shield', cls: 'main', go: () => done(1) }, { label: 'Keep it', go: () => done(0) }]);
    if (kind === K.METOO) return ask(`<b>${nm(s[I.cur])} just sheared ${s[I.x + 1]} ${wool(s[I.x])}.</b> Play Me too and take ${s[I.x + 1]} as well?`, [{ label: `Me too: take ${s[I.x + 1]}`, cls: 'main', go: () => done(1) }, { label: 'Keep the card', go: () => done(0) }]);
    if (kind === K.TRADE) return ask(`<b>${who(s[I.cur])} offers you 1 ${wool(s[I.x])} for 1 of your ${wool(s[I.x + 1])}.</b>`, [{ label: 'Trade', cls: 'main', go: () => done(1) }, { label: 'No, thanks', go: () => done(0) }]);

    const menu = () => {
      clearPick(); const left = s[I.left], W = I.wool + p * 5, by = (k) => os.filter((o) => Math.floor(o / 1000) === k), args = (k) => by(k).map((o) => decode(o));
      // cards in your hand light up when they can be played
      live = {}; const cardGo = {
        0: () => { const a = args(A.WOLF); pickLand('<b>Wolf.</b> Which land do you raid?', [...new Set(a.map((x) => x[1]))], (l) => { clearPick(); render(); ask(`<b>Steal 2 wool from whom?</b>`, a.filter((x) => x[1] === l).map(([, , q]) => ({ label: who(q), note: `${woolOf(s, q)} wool`, go: () => done(code(A.WOLF, l, q)) })).concat({ label: 'Back', cls: 'quiet', go: menu })); }, menu); },
        1: () => pickLand('<b>Spring.</b> Which land grows to 3?', args(A.SPRING).map((x) => x[1]), (l) => done(code(A.SPRING, l)), menu),
        2: () => twoBalls('<b>Dye.</b> Turn all your wool of one colour into another.', [0, 1, 2, 3, 4].map((c) => s[W + c] > 0), () => [true, true, true, true, true], (a, b) => [{ label: 'Dye it', cls: 'main', note: `${s[W + a]} wool`, go: () => done(code(A.DYE, a, b)) }], menu, 'From', 'To'),
        3: () => pickLand('<b>Lamb.</b> Where does the free sheep go?', args(A.LAMB).map((x) => x[1]), (l) => done(code(A.LAMB, l)), menu),
        4: () => ask('<b>Winter.</b> Which colour does everyone give you?', args(A.WINTER).map(([, c]) => ({ label: `${wool(c)} ${LANDS[c].name}`, note: `${Array.from({ length: s[I.n] }, (_, q) => q).filter((q) => q !== p && s[I.wool + q * 5 + c]).length} wool`, go: () => done(code(A.WINTER, c)) })).concat({ label: 'Back', cls: 'quiet', go: menu })),
        5: () => ask('<b>Adamastor.</b> Which hat do you take?', args(A.ADAMASTOR).map(([, q, c]) => ({ label: `${hat(c)} from ${who(q)}`, go: () => done(code(A.ADAMASTOR, q, c)) })).concat({ label: 'Back', cls: 'quiet', go: menu })),
      };
      [A.WOLF, A.SPRING, A.DYE, A.LAMB, A.WINTER, A.ADAMASTOR].forEach((k, t) => { if (by(k).length) live[t] = cardGo[t]; });
      render();
      const shears = args(A.SHEAR).map((x) => x[1]), sheepL = args(A.SHEEP).map((x) => x[1]), knits = args(A.KNIT).map((x) => x[1]);
      const list = left ? [
        { id: 'shear', label: 'Shear a land', off: !shears.length, go: () => { for (const l of shears) { const g = preview(l), o = g.reduce((a, b) => a + b, 0) - g[p]; notes[l] = `you ${g[p]}, others ${o}`; } pickLand('<b>Which land do you shear?</b> The labels show how much wool you and the others would get.', shears, (l) => done(code(A.SHEAR, l)), menu); } },
        { id: 'sheep', label: 'Add a sheep', note: '2 wool', off: !sheepL.length, go: () => pickLand('<b>Where does the new sheep go?</b>', sheepL, (l) => done(code(A.SHEEP, l)), menu) },
        { id: 'knit', label: 'Knit a hat', note: `${R.hatCost} of one colour`, off: !knits.length, go: () => (knits.length === 1 ? done(code(A.KNIT, knits[0])) : ask('<b>Which hat?</b>', knits.map((c) => ({ label: `${hat(c)} ${LANDS[c].name}`, go: () => done(code(A.KNIT, c)) })).concat({ label: 'Back', cls: 'quiet', go: menu }))) },
        { id: 'pawn', label: 'Place your figure', note: 'guard, raid, fair', go: () => {
          const free = args(A.PAWN).map(([, a, b]) => a * 5 + b), go = (q) => done(code(A.PAWN, Math.floor(q / 5), q % 5));
          pick = { kind: 'spot', ids: free }; board.onPick = go; render();
          const box = ask('<b>Where does your figure go?</b> Guarding keeps your sheep safe there, raiding takes wool from the others, and the fair swaps wool with the bank.', [{ label: 'Back', cls: 'quiet', go: menu }]);
          const cell = (q) => { const o = standing(s, q); return free.includes(q) ? `<button class="act" data-spot="${q}">${q < 5 ? 'Guard' : 'Raid'}</button>` : `<span class="who">${o === p ? 'you' : o >= 0 ? nm(o) : ''}</span>`; };
          const d = document.createElement('div'); d.className = 'spots';
          d.innerHTML = LANDS.map((L, l) => `<span>${wool(l)} ${L.name}</span>${cell(l)}${cell(5 + l)}`).join('') + (free.includes(FAIR) ? `<span>The fair</span><button class="act" data-spot="${FAIR}" style="grid-column:2/4">Go to the fair</button>` : '');
          box.prepend(d); for (const e of d.querySelectorAll('[data-spot]')) e.onclick = () => go(+e.dataset.spot);
        } },
        { id: 'draw', label: 'Draw 2 cards', note: '1 wool', off: !by(A.DRAW).length, go: () => done(code(A.DRAW)) },
      ] : [];
      const canTrade = by(A.OFFER).length || by(A.FAIR).length;
      list.push({ id: 'trade', label: s[I.traded] ? 'Traded this turn' : 'Trade 1 for 1', note: s[I.traded] ? '' : 'free', off: !canTrade, go: tradePanel });
      list.push({ id: 'end', label: 'End my turn', note: left ? `${left} action${left === 1 ? '' : 's'} unused` : '', cls: left ? 'quiet' : 'main', go: () => done(0) });
      ask(left ? `<b>Your turn: ${left} action${left === 1 ? '' : 's'} left.</b>${Object.keys(live).length ? ' You may also play a card.' : ''}` : `<b>No actions left.</b> You can still ${Object.keys(live).length ? 'play a card, ' : ''}${canTrade ? 'trade, or ' : ''}end your turn.`, list);
    };
    const twoBalls = (text, can1, can2, go, back, l1 = 'You give', l2 = 'You get') => {
      let a = null, b = null; clearPick(); render();
      const draw = () => {
        const row = (k, can, sel, other) => `<div class="balls">${LANDS.map((L, c) => `<button data-${k}="${c}" class="${sel === c ? 'on' : ''}" aria-pressed="${sel === c}" aria-label="${L.name}" ${can[c] && other !== c ? '' : 'disabled'}><svg viewBox="-.5 -.5 1 1">${ball(c)}</svg></button>`).join('')}</div>`;
        const ready = a != null && b != null ? go(a, b) : [], box = ask(text, [...ready, { label: 'Back', cls: 'quiet', go: back }]), d = document.createElement('div');
        d.innerHTML = `<p class="sep">${l1}</p>${row('a', can1, a, b)}<p class="sep">${l2}</p>${row('b', can2(), b, a)}`; box.prepend(d);
        for (const e of d.querySelectorAll('[data-a]')) e.onclick = () => { a = a === +e.dataset.a ? null : +e.dataset.a; draw(); };
        for (const e of d.querySelectorAll('[data-b]')) e.onclick = () => { b = b === +e.dataset.b ? null : +e.dataset.b; draw(); };
      };
      draw();
    };
    const tradePanel = () => {
      const n = s[I.n], fair = s[I.pawn + p] === FAIR, others = Array.from({ length: n }, (_, q) => q).filter((q) => q !== p);
      twoBalls('<b>Trade 1 wool for 1 wool.</b> One trade a turn.', [0, 1, 2, 3, 4].map((c) => s[I.wool + p * 5 + c] > 0), () => [0, 1, 2, 3, 4].map((c) => fair || others.some((q) => s[I.wool + q * 5 + c] > 0)), (give, get) => [
        ...(fair ? [{ label: 'Swap at the fair', cls: 'main', go: () => done(code(A.FAIR, 0, give, get)) }] : []),
        ...(s[I.offers] < R.offers ? others.filter((q) => s[I.wool + q * 5 + get] > 0).map((q) => { const no = bots[q] && tradeGain(s, q, p, give, get, W0, R) <= 0; return { label: who(q), note: no ? 'not interested' : bots[q] ? 'says yes' : 'ask', off: no, go: () => done(code(A.OFFER, q, give, get)) }; }) : []),
      ], menu);
    };
    menu();
  });
}

// ------------------------------------------------------------------ the game loop

class Sync { // every decision of a person, and every "next", is a numbered point both browsers reach
  constructor(send) { this.send = send; this.n = 0; this.got = new Map(); this.wait = new Map(); }
  receive(i, v) { if (this.wait.has(i)) this.wait.get(i)(v); else if (i >= this.n) this.got.set(i, v); }
  point(produce) {
    const i = this.n++; if (this.got.has(i)) { const v = this.got.get(i); this.got.delete(i); return Promise.resolve(v); }
    return new Promise((ok) => { let over = false; const end = (v) => { if (!over) { over = true; this.wait.delete(i); ok(v); } }; this.wait.set(i, end); if (produce) produce().then((v) => { if (!over) { this.send({ t: 'd', i, v }); end(v); } }); });
  }
}
let auto = false;
function gate(p) { // you decide when a bot starts its turn
  const go = () => new Promise((ok) => { if (auto) { setTimeout(() => ok(1), 350 / speed); return; } ask(`Next: ${who(p)}`, [{ id: 'next', label: `Let ${nm(p)} play`, cls: 'main', go: () => { ask(''); ok(1); } }]); });
  return sync ? sync.point(go) : go();
}
async function play(id) {
  let turn = 0;
  while (s[I.win] < 0) {
    const p = s[I.who];
    let o;
    if (bots[p]) { if (s[I.turns] !== turn && p === s[I.cur] && s[I.kind] === K.MAIN) { turn = s[I.turns]; await sleep(300); } o = game.level === 'learner' ? learner(s, W0, R) : choose(s, W0, R); }
    else if (p === me) o = await (sync ? sync.point(human) : human());
    else { ask(`Waiting for ${who(p)}…`); o = await sync.point(null); ask(''); }
    if (id !== session) return;
    const events = [], before = s[I.turns];
    if (!options(s, R).includes(o)) throw new Error(`Not a legal decision: ${o}`);
    moves.push(o);
    apply(s, o, R, (type, d) => events.push([type, d, s.slice()]));
    for (const [type, d, st] of events) {
      if (type === 'turn' && bots[d.p] && s[I.turns] !== before) { render(st); $('#dice').hidden = true; await gate(d.p); if (id !== session) return; ask(`${who(d.p)} is playing.`); }
      await show(type, d, st); if (id !== session) return;
    }
  }
}
function showEnd(st, d) {
  const n = st[I.n], order = Array.from({ length: n }, (_, p) => p).sort((a, b) => points(st, b, R) - points(st, a, R));
  $('#end-box').innerHTML = `<h1>${d.p === me ? 'You win!' : `${nm(d.p)} wins`}</h1><p class="lede">${d.time ? 'Time is up, and the most points wins' : `${points(st, d.p, R)} points`} in round ${st[I.round]}.</p>
    <div class="scroll"><table><tr><th>Player</th><th>Points</th><th>Hats</th><th>Golden beanies</th><th>Hidden</th></tr>${order.map((p) => `<tr><td>${who(p)}</td><td><b>${points(st, p, R)}</b></td><td>${LANDS.map((_, c) => hat(c).repeat(st[I.hats + p * 5 + c])).join('')}</td><td>${GOLDS.filter((_, g) => st[I.gold + g] === p).map((g) => g[0].slice(4)).join(', ') || 'none'}</td><td>${st[I.cards + p * T + 6]}</td></tr>`).join('')}</table></div>
    <p class="saved" id="saved">${game.humans.length && (mode === 'solo' || me === 0) ? 'Saving the game for the stats…' : mode === 'net' ? 'Your friend\'s browser saves this game for the stats.' : ''}</p>
    <div class="row">${net ? '' : '<button class="big" id="again">Play again</button>'}<button class="big soft" id="look">Look at the board</button></div>`;
  if (game.humans.length && (mode === 'solo' || me === 0)) store(st);
  $('#end').hidden = false; ask(`${d.p === me ? 'You won' : `${nm(d.p)} won`}.`, [{ label: 'Show the result', go: () => { $('#end').hidden = false; } }]);
  if (!net) $('#again').onclick = () => start({ mode });
  $('#look').onclick = () => { $('#end').hidden = true; };
}

const myName = (fallback = 'Player') => { const v = $('#my-name').value.trim().slice(0, 14); try { if (v) localStorage.setItem('beanies-name', v); } catch { /* fine */ } return v || fallback; };
try { $('#my-name').value = localStorage.getItem('beanies-name') || ''; } catch { /* fine */ }

// The whole game is its seed and its decisions; the summary is worked out once, here, for the dashboard
async function store(st) {
  const el = $('#saved'), rec = { key: Math.random().toString(36).slice(2, 12), v: VERSION, at: game.at, mode, level: game.level, n: R.n, seed: game.seed, names: JSON.stringify(game.real), humans: game.humans.join(','), d: moves.map((x) => x.toString(36)).join('.') };
  try {
    rec.sum = JSON.stringify(analyse({ seed: rec.seed, n: rec.n, names: game.real, humans: game.humans, d: moves }));
    const id = await saveGame(rec);
    el.innerHTML = `Saved. <a href="stats/#g-${encodeURIComponent(id)}">See what happened in this game</a>`;
  } catch (e) {
    console.warn(e);
    el.textContent = `Not saved yet: ${e.message}. This browser keeps it and tries again next time.`;
  }
}

function start(o) { // mode: solo, watch or net
  const id = ++session; mode = o.mode; R = { ...RULES, n: o.n || +$('#count').value };
  for (const q of ['#start', '#end', '#dice']) $(q).hidden = true; $('#log').innerHTML = ''; shown.clear(); clearPick(); ask('');
  const B = ['Ana', 'Bruno', 'Carla', 'Duarte', 'Eva'];
  if (o.mode === 'net') { me = o.seat; names = [o.names[0], B[0], o.names[1], B[1], B[2]].slice(0, R.n); bots = [false, true, false, true, true].slice(0, R.n); } else if (o.mode === 'watch') { me = null; names = B.slice(0, R.n); bots = names.map(() => true); } else { me = 0; names = ['You', ...B].slice(0, R.n); bots = names.map((_, i) => i > 0); }
  const mine = myName(), real = o.mode === 'solo' ? [mine, ...names.slice(1)] : names;
  game = { level: o.level || $('#level').value, seed: o.seed ?? Math.floor(Math.random() * 2 ** 31), real, humans: bots.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0), at: Date.now() };
  moves = [];
  sync = null; if (o.mode === 'net') { sync = new Sync((m) => net.send(m)); net.onData = (m) => { if (m.t === 'd') sync.receive(m.i, m.v); }; }
  s = create(game.seed, R); render(); banner('Everyone places two sheep.');
  play(id).catch((e) => { console.error(e); ask(`Something went wrong: ${esc(e.message)}`); });
}

// ------------------------------------------------------------------ with a friend, by link

const PEER = 'beanies-v3-tfc-';
function wrap(conn) {
  const w = { onData: null, send: (m) => conn.open && conn.send(m) };
  conn.on('data', (m) => { if (w.onData) w.onData(m); });
  conn.on('close', () => { session++; ask('<b>Your friend disconnected.</b> Start a new game to keep playing.'); }); return w;
}
function host() {
  const name = myName('One'), room = Math.random().toString(36).slice(2, 8), peer = new window.Peer(PEER + room), link = `${location.origin}${location.pathname}?join=${room}`;
  $('#net-status').textContent = 'Setting up the room…';
  peer.on('open', () => { $('#net-status').innerHTML = `Send this link to your friend and keep this tab open:<br><input id="share" readonly value="${link}"><br><button class="big soft" id="copy">Copy the link</button>`; $('#copy').onclick = () => { navigator.clipboard.writeText(link); $('#copy').textContent = 'Copied'; }; });
  peer.on('error', (e) => { $('#net-status').textContent = `Couldn't set up the room (${e.type}). Try again.`; });
  peer.on('connection', (conn) => { if (net) { conn.on('open', () => conn.close()); return; } conn.on('open', () => { net = wrap(conn); net.onData = (m) => { if (m.t !== 'hello') return; const o = { seed: Math.floor(Math.random() * 2 ** 31), n: +$('#count').value, names: [name, String(m.name || 'Two').slice(0, 14)], level: $('#level').value }; net.send({ t: 'start', ...o }); start({ mode: 'net', seat: 0, ...o }); }; }); });
}
function join(room) {
  const name = myName('Two'), peer = new window.Peer(); $('#net-status').textContent = 'Connecting…';
  peer.on('error', (e) => { $('#net-status').textContent = `Couldn't connect (${e.type}). Ask your friend for a new link.`; });
  peer.on('open', () => { const conn = peer.connect(PEER + room, { reliable: true }); conn.on('open', () => { net = wrap(conn); net.onData = (m) => { if (m.t === 'start') start({ mode: 'net', seat: 2, seed: m.seed, n: m.n === 4 ? 4 : 5, names: m.names.map(String), level: m.level === 'learner' ? 'learner' : 'normal' }); }; net.send({ t: 'hello', name }); }); });
}

// ------------------------------------------------------------------ controls

$('#play-btn').onclick = () => start({ mode: 'solo' }); $('#watch-btn').onclick = () => { $('#auto').checked = auto = true; start({ mode: 'watch' }); };
$('#friend-btn').onclick = () => { $('#net-box').hidden = false; $('#my-name').focus(); }; $('#host-btn').onclick = host;
$('#new-btn').onclick = () => { if (net) { if (confirm('Leave this game with your friend?')) location.href = location.pathname; return; } $('#start').hidden = false; };
$('#rules-btn').onclick = $('#start-rules').onclick = () => { $('#rules').hidden = false; }; $('#rules .close').onclick = () => { $('#rules').hidden = true; };
$('#rules').onclick = (e) => { if (e.target.id === 'rules') $('#rules').hidden = true; }; document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#rules').hidden = true; });
$('#auto').onchange = (e) => { auto = e.target.checked; if (auto) $('[data-act=next]')?.click(); };
for (const b of document.querySelectorAll('[data-speed]')) b.onclick = () => { speed = +b.dataset.speed; for (const x of document.querySelectorAll('[data-speed]')) x.classList.toggle('on', x === b); };
$('#die-key').innerHTML = LANDS.map((_, c) => `${c + 1} ${wool(c)}`).join(', ');
$('#gold-help').innerHTML = GOLDS.map(([a, b], g) => `<div class="help">${goldHat(g)}<span><b>${a}, ${RULES.gold[g]} points.</b> ${b}. ${g < 2 ? 'The first to do it keeps it.' : g === 2 ? 'It moves to whoever has more.' : g === 3 ? 'Every time your figure or a Wolf takes wool counts as one raid. It moves to whoever has more.' : 'Only trades on your own turn count, with players or at the fair. It moves to whoever has more.'}</span></div>`).join('');
$('#card-help').className = 'cards2'; $('#card-help').innerHTML = CARDS.map((c, i) => `<div class="card"><b>${CARD[c][0]} ×${RULES.deck[i]}</b>${CARD[c][1]}</div>`).join('');
$('#start-hats').innerHTML = LANDS.map((L, c) => `<g transform="translate(${(c - 2) * 2.1} 0)">${beanie(L.hex, L.deep)}</g>`).join('');
const room = new URLSearchParams(location.search).get('join');
if (room) { $('#net-box').hidden = false; $('#host-btn').hidden = true; $('#join-btn').hidden = false; $('#start .row').hidden = true; $('#count').parentElement.hidden = true; $('#level').parentElement.hidden = true; $('#start .lede').textContent = 'A friend invited you to a game of Beanies: the two of you and some bots.'; $('#join-btn').onclick = () => join(room); }
s = create(7, { ...RULES }); names = ['Ana', 'Bruno', 'Carla', 'Duarte', 'Eva']; for (let i = 0; i < 10; i++) apply(s, choose(s, W0, RULES), RULES); render(); // a board to look at behind the start screen
retry();
{
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, touch = matchMedia('(pointer: coarse)').matches, el = $('#install');
  if (!standalone && touch) {
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) { el.hidden = false; el.innerHTML = 'On iPhone: tap <b>Share</b>, then <b>Add to Home Screen</b>, to play it like an app.'; }
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); el.hidden = false; el.innerHTML = '<button id="install-btn">Install the app</button>Plays full screen, from your home screen.'; $('#install-btn').onclick = () => { e.prompt(); el.hidden = true; }; });
  }
}
window.__beanies = { get s() { return s; }, get me() { return me; }, SIZE };
