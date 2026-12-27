// Beanies v3: rules engine. The same file runs in the simulator and on the online prototype.
// The whole game is one Int32Array, so bots can copy it quickly. It always waits for one decision:
// `pending(s)` says whose and which, `options(s)` lists the answers, `apply(s, option)` carries on.

export const RULES = {
  n: 5, target: 9, rounds: 15, actions: 2, hatCost: 4, sheepCost: 2, drawCost: 1, draws: 2, six: 'card', woolLimit: 10, cap: 3, dice: 2, plots: 6, flock: 8,
  gold: [3, 3, 2, 2, 2], localNeed: 4, flockMin: 5, raidMin: 3, dealMin: 4, raidTake: 1, guardBonus: 1, shearBonus: 0,
  startWool: [0, 0, 1, 1, 2], handLimit: 5, offers: 3, hatsPerColour: 7,
  deck: [8, 5, 6, 5, 3, 2, 4, 4, 4], // in the order of CARDS
};
export const VERSION = 'v3.1'; // change it whenever the rules change, so saved games know which rules they were played with
export const CARDS = ['wolf', 'spring', 'dye', 'lamb', 'winter', 'adamastor', 'hidden', 'shield', 'metoo'];
export const GOLD = ['explorer', 'local', 'shepherd', 'raider', 'merchant'];
const [WOLF, SPRING, DYE, LAMB, WINTER, ADAM, HIDDEN, SHIELD, METOO] = CARDS.map((_, i) => i);
const T = CARDS.length;

// Decisions, and the kinds of option on your turn
export const K = { SETUP: 0, GROW: 1, MAIN: 2, PAY: 3, SHIELD: 4, METOO: 5, TRADE: 6 };
export const A = { END: 0, SHEAR: 1, SHEEP: 2, KNIT: 3, PAWN: 4, DRAW: 5, FAIR: 6, OFFER: 7, WOLF: 8, SPRING: 9, DYE: 10, LAMB: 11, WINTER: 12, ADAMASTOR: 13 };
export const code = (kind, x = 0, y = 0, z = 0) => kind * 1000 + x * 100 + y * 10 + z;
export const decode = (o) => [Math.floor(o / 1000), Math.floor(o / 100) % 10, Math.floor(o / 10) % 10, o % 10];
export const FAIR = 10; // a figure stands on 0-4 (guarding land l), 5-9 (raiding land l - 5), 10 (at the fair) or -1

// Layout
let z = 0; const at = (len) => { const o = z; z += len; return o; };
export const I = {
  rng: at(1), n: at(1), round: at(1), first: at(1), cur: at(1), win: at(1), left: at(1), carded: at(1), traded: at(1), offers: at(1),
  kind: at(1), who: at(1), x: at(6), step: at(1), turns: at(1), done: at(1),
  thick: at(5), bank: at(5), deck: at(T), gold: at(5),
  wool: at(25), hats: at(25), sheep: at(25), cards: at(5 * T), pawn: at(5), raids: at(5), deals: at(5),
};
export const SIZE = z;

export function rand(s) { // 0..1, and moves the dice on
  const a = (s[I.rng] = (s[I.rng] + 0x6d2b79f5) | 0);
  let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (s, n) => Math.floor(rand(s) * n);

export const sum5 = (s, o) => s[o] + s[o + 1] + s[o + 2] + s[o + 3] + s[o + 4];
export const woolOf = (s, p) => sum5(s, I.wool + p * 5);
export const hatsOf = (s, p) => sum5(s, I.hats + p * 5);
export const flockOf = (s, p) => sum5(s, I.sheep + p * 5);
export const cardsOf = (s, p) => { let t = 0; for (let k = 0; k < T; k++) t += s[I.cards + p * T + k]; return t; };
export const sheepIn = (s, l) => { let t = 0; for (let p = 0; p < s[I.n]; p++) t += s[I.sheep + p * 5 + l]; return t; };
export const goldOf = (s, p) => { let t = 0; for (let g = 0; g < 5; g++) t += s[I.gold + g] === p ? 1 : 0; return t; };
export const openPoints = (s, p, R = RULES) => { let t = hatsOf(s, p); for (let g = 0; g < 5; g++) if (s[I.gold + g] === p) t += R.gold[g]; return t; };
export const points = (s, p, R = RULES) => openPoints(s, p, R) + s[I.cards + p * T + HIDDEN];
export const has = (s, p, t) => s[I.cards + p * T + t] > 0;
export const standing = (s, spot) => { for (let p = 0; p < s[I.n]; p++) if (s[I.pawn + p] === spot) return p; return -1; };

export function create(seed, R = RULES) {
  const s = new Int32Array(SIZE);
  s[I.rng] = seed; for (let i = 0; i < 4; i++) rand(s);
  s[I.n] = R.n; s[I.round] = 1; s[I.win] = -1; s[I.first] = s[I.cur] = int(s, R.n);
  for (let i = 0; i < 5; i++) { s[I.thick + i] = 1; s[I.bank + i] = R.hatsPerColour; s[I.gold + i] = -1; s[I.pawn + i] = -1; }
  R.deck.forEach((c, t) => { s[I.deck + t] = c; });
  for (let i = 0; i < R.n; i++) { const p = (s[I.first] + i) % R.n; for (let k = 0; k < R.startWool[i]; k++) s[I.wool + p * 5 + int(s, 5)]++; }
  s[I.kind] = K.SETUP; s[I.who] = s[I.first];
  return s;
}

export const pending = (s) => ({ kind: s[I.kind], who: s[I.who] });

// ---------------------------------------------------------------- options

export function options(s, R = RULES) {
  const out = [], p = s[I.who];
  switch (s[I.kind]) {
    case K.SETUP: for (let l = 0; l < 5; l++) if (sheepIn(s, l) < Math.min(3, R.plots) && !s[I.sheep + p * 5 + l]) out.push(l); return out;
    case K.GROW: for (let l = 0; l < 5; l++) if (s[I.thick + l] < R.cap) out.push(l); return out;
    case K.PAY: for (let c = 0; c < 5; c++) if (s[I.wool + p * 5 + c]) out.push(c); return out;
    case K.MAIN: return mainOptions(s, p, R);
    default: return [1, 0];
  }
}

function mainOptions(s, p, R) {
  const out = [A.END * 1000], W = I.wool + p * 5, C = I.cards + p * T, n = s[I.n];
  const room = [0, 1, 2, 3, 4].map((l) => sheepIn(s, l) < R.plots), lamb = flockOf(s, p) < R.flock;
  if (s[I.left] > 0) {
    for (let l = 0; l < 5; l++) if (s[I.thick + l] > 0 && sheepIn(s, l) > 0) out.push(code(A.SHEAR, l));
    if (lamb && woolOf(s, p) >= R.sheepCost) for (let l = 0; l < 5; l++) if (room[l]) out.push(code(A.SHEEP, l));
    for (let c = 0; c < 5; c++) if (s[W + c] >= R.hatCost && s[I.bank + c] > 0) out.push(code(A.KNIT, c));
    for (let q = 0; q < 10; q++) if (standing(s, q) < 0) out.push(code(A.PAWN, Math.floor(q / 5), q % 5));
    if (s[I.pawn + p] !== FAIR) out.push(code(A.PAWN, 2, 0));
    if (woolOf(s, p) >= R.drawCost) out.push(code(A.DRAW));
  }
  if (!s[I.traded]) {
    if (s[I.pawn + p] === FAIR) for (let c = 0; c < 5; c++) if (s[W + c]) for (let d = 0; d < 5; d++) if (d !== c) out.push(code(A.FAIR, 0, c, d));
    if (s[I.offers] < R.offers) for (let q = 0; q < n; q++) if (q !== p) for (let c = 0; c < 5; c++) if (s[W + c]) for (let d = 0; d < 5; d++) if (d !== c && s[I.wool + q * 5 + d]) out.push(code(A.OFFER, q, c, d));
  }
  if (!s[I.carded]) {
    if (s[C + WOLF]) for (let l = 0; l < 5; l++) for (let q = 0; q < n; q++) if (q !== p && s[I.sheep + q * 5 + l] && s[I.pawn + q] !== l && woolOf(s, q)) out.push(code(A.WOLF, l, q));
    if (s[C + SPRING]) for (let l = 0; l < 5; l++) if (s[I.thick + l] < R.cap) out.push(code(A.SPRING, l));
    if (s[C + DYE]) for (let c = 0; c < 5; c++) if (s[W + c]) for (let d = 0; d < 5; d++) if (d !== c) out.push(code(A.DYE, c, d));
    if (s[C + LAMB] && lamb) for (let l = 0; l < 5; l++) if (room[l]) out.push(code(A.LAMB, l));
    if (s[C + WINTER]) for (let c = 0; c < 5; c++) for (let q = 0; q < n; q++) if (q !== p && s[I.wool + q * 5 + c]) { out.push(code(A.WINTER, c)); break; }
    if (s[C + ADAM]) for (let q = 0; q < n; q++) if (q !== p && hatsOf(s, q) > hatsOf(s, p)) for (let c = 0; c < 5; c++) if (s[I.hats + q * 5 + c]) out.push(code(A.ADAMASTOR, q, c));
  }
  return out;
}

// ---------------------------------------------------------------- carrying on

// `say(type, data)` is called for everything that happens, so a page can show it
const quiet = () => {};

export function apply(s, o, R = RULES, say = quiet) {
  const p = s[I.who], n = s[I.n];
  switch (s[I.kind]) {
    case K.SETUP: {
      s[I.sheep + p * 5 + o]++; say('sheep', { p, l: o, setup: true });
      const i = ++s[I.step];
      if (i === 2 * n) { startTurn(s, R, say); return; }
      s[I.who] = (s[I.first] + (i < n ? i : 2 * n - 1 - i)) % n;
      return;
    }
    case K.GROW: grow(s, o, R, say); s[I.x]--; nextGrow(s, R, say); return;
    case K.PAY:
      s[I.wool + p * 5 + o]--; say('pay', { p, c: o });
      if (--s[I.x] > 0) return;
      if (s[I.x + 1] === -2) { pass(s, R, say); return; } // that was the end of the turn
      if (s[I.x + 1] < 0) for (let i = 0; i < R.draws; i++) draw(s, p, R, say); else addSheep(s, p, s[I.x + 1], R, say);
      main(s, R, say); return;
    case K.SHIELD: {
      const q = s[I.who];
      if (o) { s[I.cards + q * T + SHIELD]--; say('shield', { p: q, from: s[I.cur] }); } else hit(s, q, R, say);
      nextTarget(s, q, R, say); return;
    }
    case K.METOO: {
      if (o) { const l = s[I.x], g = s[I.x + 1]; s[I.cards + p * T + METOO]--; s[I.wool + p * 5 + l] += g; say('metoo', { p, l, g }); }
      nextMetoo(s, p, R, say); return;
    }
    case K.TRADE: {
      const q = s[I.cur], give = s[I.x], get = s[I.x + 1];
      if (o) {
        s[I.wool + q * 5 + give]--; s[I.wool + p * 5 + give]++; s[I.wool + p * 5 + get]--; s[I.wool + q * 5 + get]++;
        say('trade', { p: q, q: p, give, get }); deal(s, q, R, say);
      } else say('refused', { p: q, q: p, give, get });
      main(s, R, say); return;
    }
    default: act(s, p, o, R, say);
  }
}

function act(s, p, o, R, say) {
  const [kind, x, y, w] = decode(o), W = I.wool + p * 5, C = I.cards + p * T;
  const use = (t) => { s[C + t]--; s[I.carded] = 1; s[I.x + 5] = t; say('card', { p, t, x, y, w }); };
  switch (kind) {
    case A.END: endTurn(s, R, say); return;
    case A.SHEAR: s[I.left]--; shear(s, p, x, R, say); return;
    case A.SHEEP: s[I.left]--; s[I.x] = R.sheepCost; s[I.x + 1] = x; s[I.kind] = K.PAY; return;
    case A.KNIT: s[I.left]--; s[W + x] -= R.hatCost; s[I.bank + x]--; s[I.hats + p * 5 + x]++; say('knit', { p, c: x }); setGolds(s, p, R, say); break;
    case A.PAWN: s[I.left]--; s[I.pawn + p] = x * 5 + y; say('pawn', { p, spot: x * 5 + y }); break;
    case A.DRAW: s[I.left]--; if (R.drawCost) { s[I.x] = R.drawCost; s[I.x + 1] = -1; s[I.kind] = K.PAY; return; } for (let i = 0; i < R.draws; i++) draw(s, p, R, say); break;
    case A.FAIR: s[W + y]--; s[W + w]++; say('fair', { p, give: y, get: w }); deal(s, p, R, say); break;
    case A.OFFER: s[I.offers]++; s[I.x] = y; s[I.x + 1] = w; s[I.kind] = K.TRADE; s[I.who] = x; say('offer', { p, q: x, give: y, get: w }); return;
    case A.SPRING: use(SPRING); s[I.thick + x] = R.cap; say('grow', { l: x }); break;
    case A.DYE: use(DYE); s[W + y] += s[W + x]; s[W + x] = 0; break;
    case A.LAMB: use(LAMB); addSheep(s, p, x, R, say); break;
    case A.WOLF: {
      const old = standing(s, 5 + x); use(WOLF);
      if (old >= 0 && old !== p) { s[I.pawn + old] = -1; say('kicked', { p: old, l: x }); }
      s[I.pawn + p] = 5 + x; say('pawn', { p, spot: 5 + x });
      s[I.x] = 1 << y; s[I.x + 1] = x; nextTarget(s, p, R, say); return;
    }
    case A.WINTER: use(WINTER); s[I.x] = 0; for (let q = 0; q < s[I.n]; q++) if (q !== p && s[I.wool + q * 5 + x]) s[I.x] |= 1 << q; s[I.x + 1] = x; nextTarget(s, p, R, say); return;
    case A.ADAMASTOR: use(ADAM); s[I.x] = 1 << x; s[I.x + 1] = y; nextTarget(s, p, R, say); return;
  }
  main(s, R, say);
}

function main(s, R, say) { // back to the player whose turn it is, unless they have just won
  s[I.kind] = K.MAIN; s[I.who] = s[I.cur];
  if (points(s, s[I.cur], R) >= R.target) { s[I.win] = s[I.cur]; say('win', { p: s[I.cur] }); }
}

function draw(s, p, R, say) {
  let t = 0; for (let k = 0; k < T; k++) t += s[I.deck + k];
  if (!t) { // shuffle the used cards back in: whatever is in nobody's hand
    for (let k = 0; k < T; k++) { let held = 0; for (let q = 0; q < s[I.n]; q++) held += s[I.cards + q * T + k]; s[I.deck + k] = R.deck[k] - held; t += s[I.deck + k]; }
    if (!t) return;
  }
  let k = int(s, t), c = 0; while (k >= s[I.deck + c]) k -= s[I.deck + c++];
  s[I.deck + c]--; s[I.cards + p * T + c]++; say('draw', { p, t: c });
}

function addSheep(s, p, l, R, say) { s[I.sheep + p * 5 + l]++; say('sheep', { p, l }); setGolds(s, p, R, say); }
function deal(s, p, R, say) { s[I.traded] = 1; s[I.deals + p]++; setGolds(s, p, R, say); }

// Golden beanies: the first two stay with whoever gets them first, the others go to whoever has most
function setGolds(s, p, R, say) {
  const take = (g) => { const from = s[I.gold + g]; if (from === p) return; s[I.gold + g] = p; say('gold', { p, g, from }); };
  if (s[I.gold] < 0 || s[I.gold + 1] < 0) {
    let kinds = 0, most = 0; for (let c = 0; c < 5; c++) { const h = s[I.hats + p * 5 + c]; if (h) kinds++; if (h > most) most = h; }
    if (s[I.gold] < 0 && kinds === 5) take(0);
    if (s[I.gold + 1] < 0 && most >= R.localNeed) take(1);
  }
  const race = (g, count, min) => { const h = s[I.gold + g], x = count(p); if (x >= min && (h < 0 || x > count(h))) take(g); };
  race(2, (q) => flockOf(s, q), R.flockMin); race(3, (q) => s[I.raids + q], R.raidMin); race(4, (q) => s[I.deals + q], R.dealMin);
}

function shear(s, p, l, R, say) {
  const d = s[I.thick + l], n = s[I.n], guard = standing(s, l), raider = standing(s, 5 + l), got = new Array(n).fill(0), lost = new Array(n).fill(0);
  s[I.thick + l] = 0; let loot = 0;
  for (let q = 0; q < n; q++) {
    const k = s[I.sheep + q * 5 + l]; if (!k) continue;
    got[q] = k * d + (q === guard ? R.guardBonus : 0);
    if (raider >= 0 && q !== raider && q !== guard) { const t = Math.min(R.raidTake, got[q]); got[q] -= t; loot += t; lost[q] = t; }
  }
  if (loot) got[raider] += loot;
  got[p] += R.shearBonus;
  for (let q = 0; q < n; q++) s[I.wool + q * 5 + l] += got[q];
  say('shear', { p, l, d, got, lost, guard, raider: loot ? raider : -1, loot });
  if (loot) { s[I.raids + raider]++; setGolds(s, raider, R, say); }
  s[I.x] = l; s[I.x + 1] = got[p];
  nextMetoo(s, p, R, say);
}

function nextMetoo(s, from, R, say) {
  const n = s[I.n], cur = s[I.cur];
  if (s[I.x + 1] > 0) for (let q = (from + 1) % n; q !== cur; q = (q + 1) % n) if (has(s, q, METOO)) { s[I.kind] = K.METOO; s[I.who] = q; return; }
  main(s, R, say);
}

function nextTarget(s, from, R, say) { // an attack card reaches each of its targets in turn
  const n = s[I.n], cur = s[I.cur];
  for (let q = (from + 1) % n; q !== cur; q = (q + 1) % n) if (s[I.x] & (1 << q)) {
    if (has(s, q, SHIELD)) { s[I.kind] = K.SHIELD; s[I.who] = q; return; }
    hit(s, q, R, say);
  }
  main(s, R, say);
}

function hit(s, q, R, say) {
  const p = s[I.cur], x = s[I.x + 1];
  if (s[I.x + 5] === WOLF) { // two wool at random
    const took = []; for (let i = 0; i < 2; i++) { const t = woolOf(s, q); if (!t) break; let k = int(s, t), c = 0; while (k >= s[I.wool + q * 5 + c]) k -= s[I.wool + q * 5 + c++]; s[I.wool + q * 5 + c]--; s[I.wool + p * 5 + c]++; took.push(c); }
    say('stolen', { p, q, took }); if (took.length) { s[I.raids + p]++; setGolds(s, p, R, say); }
  } else if (s[I.x + 5] === WINTER) { s[I.wool + q * 5 + x]--; s[I.wool + p * 5 + x]++; say('stolen', { p, q, took: [x] }); }
  else { s[I.hats + q * 5 + x]--; s[I.hats + p * 5 + x]++; say('hatstolen', { p, q, c: x }); setGolds(s, p, R, say); }
}

function grow(s, l, R, say) { if (s[I.thick + l] < R.cap) s[I.thick + l]++; say('grow', { l }); }

function startTurn(s, R, say) {
  const p = s[I.cur]; s[I.turns]++; s[I.who] = p; s[I.left] = R.actions; s[I.carded] = s[I.traded] = s[I.offers] = 0;
  say('turn', { p, round: s[I.round] });
  if (points(s, p, R) >= R.target) { main(s, R, say); return; }
  const dice = []; let six = 0;
  for (let i = 0; i < R.dice; i++) { const d = int(s, 6); dice.push(d + 1); if (d === 5) six++; }
  say('roll', { p, dice });
  for (const d of dice) if (d <= 5) grow(s, d - 1, R, say);
  if (R.six === 'card') { for (let i = 0; i < six; i++) draw(s, p, R, say); six = 0; }
  s[I.x] = six; nextGrow(s, R, say);
}

function nextGrow(s, R, say) {
  let room = false; for (let l = 0; l < 5; l++) if (s[I.thick + l] < R.cap) room = true;
  if (s[I.x] > 0 && room) { s[I.kind] = K.GROW; s[I.who] = s[I.cur]; } else main(s, R, say);
}

function endTurn(s, R, say) {
  const p = s[I.cur], extra = woolOf(s, p) - R.woolLimit;
  while (cardsOf(s, p) > R.handLimit) { // over the limit: lose a random card that isn't a hidden beanie
    let t = 0; for (let k = 0; k < T; k++) if (k !== HIDDEN) t += s[I.cards + p * T + k];
    if (!t) break; let k = int(s, t), c = 0; for (; c < T; c++) { if (c === HIDDEN) continue; if (k < s[I.cards + p * T + c]) break; k -= s[I.cards + p * T + c]; }
    s[I.cards + p * T + c]--; say('discard', { p, t: c });
  }
  if (extra > 0) { s[I.x] = extra; s[I.x + 1] = -2; s[I.kind] = K.PAY; s[I.who] = p; say('toomuch', { p, extra }); return; }
  pass(s, R, say);
}

function pass(s, R, say) {
  const p = s[I.cur], n = s[I.n];
  say('endturn', { p });
  s[I.cur] = (p + 1) % n;
  if (s[I.cur] === s[I.first] && ++s[I.round] > R.rounds) { // time is up: most points, then most wool
    let best = -1, b = -1; for (let i = 0; i < n; i++) { const q = (s[I.first] + i) % n, v = points(s, q, R) * 1000 + woolOf(s, q); if (v >= b) { b = v; best = q; } }
    s[I.round] = R.rounds; s[I.done] = 1; s[I.win] = best; say('win', { p: best, time: true }); return;
  }
  startTurn(s, R, say);
}
