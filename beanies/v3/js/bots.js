// Beanies v3: the bots. The sensible bot looks one decision ahead: it tries every option, scores
// the position for itself and for the others, and takes the best. Its weights are tuned by self-play.
import { RULES, CARDS, K, A, I, FAIR, code, decode, options, apply, points, openPoints, rand, sheepIn, standing, hatsOf, woolOf, flockOf, cardsOf } from './engine.js';

const T = CARDS.length, HIDDEN = 6, SHIELD = 7, METOO = 8;

// What a position is worth to a player, in points. Tuned by self-play (node lab.mjs tune)
export const W0 = {
  hatReady: 0.28, hatPart: 0.29, wool: 0.02, explorer: 5.987, local: 3.92, shepherd: 1.044, raider: 1.293, merchant: 2.47, sheep: 0.486, spread: 0.091, thick: 0.149,
  guard: 0.049, raid: 0.023, fair: 0.082, opp: 0.237, lead: 0.351, myShear: 0.397, wolf: 0.227, spring: 0.05,
  dye: 0.227, lamb: 0.189, winter: 0.27, adamastor: 1.869, hidden: 4.88, shield: 0.085, metoo: 0.527,
};
const CW = CARDS;

// `open`: seen by someone else, who knows how many cards p holds but not which ones
export function value(s, p, W, R = RULES, open = false) {
  const w = I.wool + p * 5, h = I.hats + p * 5, f = I.sheep + p * 5, c = I.cards + p * T, n = s[I.n];
  const pts = open ? openPoints(s, p, R) + cardsOf(s, p) * HIDDEN_SHARE : points(s, p, R); let v = pts, kinds = 0, most = 0, most2 = 0, flock = 0;
  for (let i = 0; i < 5; i++) { const x = s[h + i]; if (x) kinds++; if (x > most) most = x; flock += s[f + i]; }
  const left = Math.max(0.15, 1 - pts / R.target), G = R.gold;
  // wool: how close each colour is to a hat, and what that hat would bring
  const exp = s[I.gold] < 0, loc = s[I.gold + 1] < 0;
  for (let i = 0; i < 5; i++) {
    const x = s[w + i]; if (!x) continue;
    let hat = 1;
    if (exp && !s[h + i]) hat += W.explorer * G[0] * (kinds + 1) / 15;
    if (loc && s[h + i] === most && most) hat += W.local * G[1] * (most + 1) / (2 * R.localNeed + 2);
    const full = s[I.bank + i] > 0 ? Math.min(Math.floor(x / R.hatCost), s[I.bank + i]) : 0, rest = x - full * R.hatCost;
    v += hat * W.hatReady * Math.min(full, 2) + W.wool * x;
    if (x > R.woolLimit) v -= W.wool * (x - R.woolLimit);
    if (s[I.bank + i] > full) { const q = Math.min(1, rest / R.hatCost); v += hat * W.hatPart * q * q; }
  }
  // the five golden beanies: a closer race is worth more
  if (exp) v += W.explorer * G[0] * (kinds / 5) ** 2 * 0.6;
  if (loc) v += W.local * G[1] * Math.min(1, most / R.localNeed) ** 2 * 0.6;
  const race = (g, mine, off, min, k) => {
    if (s[I.gold + g] === p) { let o = 0; for (let q = 0; q < n; q++) if (q !== p) { const x = off < 0 ? flockOf(s, q) : s[off + q]; if (x > o) o = x; } v += k * 0.12 * Math.min(3, mine - o); return; }
    const need = s[I.gold + g] < 0 ? min : Math.max(min, (off < 0 ? flockOf(s, s[I.gold + g]) : s[off + s[I.gold + g]]) + 1);
    v += k * G[g] * 0.6 * Math.min(1, mine / need) ** 2 * (need - mine > 4 ? 0.4 : 1);
  };
  race(2, flock, -1, R.flockMin, W.shepherd); race(3, s[I.raids + p], I.raids, R.raidMin, W.raider); race(4, s[I.deals + p], I.deals, R.dealMin, W.merchant);
  // the board: sheep, wool waiting on them, and the figure
  const spot = s[I.pawn + p];
  for (let l = 0; l < 5; l++) {
    const k = s[f + l]; if (!k) continue;
    v += left * W.sheep * k + W.spread * left + W.thick * k * s[I.thick + l];
    const r = standing(s, 5 + l); if (r >= 0 && r !== p && spot !== l) v -= left * W.raid;
  }
  if (spot === FAIR) v += W.fair * left;
  else if (spot >= 5) { let o = 0; const g = standing(s, spot - 5); for (let q = 0; q < n; q++) if (q !== p && q !== g && s[I.sheep + q * 5 + spot - 5]) o++; v += left * W.raid * o * (1 + 0.3 * s[I.thick + spot - 5]); }
  else if (spot >= 0 && s[f + spot]) v += left * W.guard * (1 + s[f + spot] * 0.3);
  if (open) v += (W.cardAvg ?? AVG(W)) * (left * 0.7 + 0.3) * cardsOf(s, p) * (1 - HIDDEN_SHARE) ** 0.8;
  else for (let t = 0; t < T; t++) if (t !== HIDDEN && s[c + t]) v += W[CW[t]] * (left * 0.7 + 0.3) * s[c + t] ** 0.8;
  return v;
}

export function score(s, p, W, R = RULES) {
  let o = 0, top = -1; const n = s[I.n];
  if (s[I.win] >= 0) return s[I.win] === p ? 100 : -100;
  for (let q = 0; q < n; q++) if (q !== p) { const v = value(s, q, W, R, true); o += v; if (v > top) top = v; }
  return value(s, p, W, R) - W.opp * o / (n - 1) - W.lead * top;
}

const buf = new Int32Array(I.deals + 5);
function after(s, o, p, W, R) { // score once this option and what it forces are done
  buf.set(s); buf[I.rng] ^= 0x5bd1e995; // what chance does next is unknown: imagine it with other dice
  apply(buf, o, R);
  for (let g = 0; g < 20 && buf[I.win] < 0 && buf[I.kind] !== K.MAIN; g++) {
    const k = buf[I.kind];
    if (k === K.PAY) apply(buf, cheapest(buf, buf[I.who], W, R), R);
    else if (k === K.SHIELD) apply(buf, buf[I.who] === p ? 1 : 0, R); // nobody knows who holds a Shield else if (k === K.METOO) apply(buf, 0, R); else break;
  }
  return score(buf, p, W, R);
}

const tmp = new Int32Array(I.deals + 5);
function cheapest(s, p, W, R) { // the wool this player misses least
  tmp.set(s); let b = -1, m = -1e9;
  for (let c = 0; c < 5; c++) { const i = I.wool + p * 5 + c; if (!tmp[i]) continue; tmp[i]--; const v = value(tmp, p, W, R); tmp[i]++; if (v > m) { m = v; b = c; } }
  return b;
}

// Would this player say yes to giving `get` and receiving `give`? Returns how much they gain.
export function tradeGain(s, q, from, give, get, W, R = RULES, b = value(s, q, W, R), m = value(s, from, W, R, true)) {
  const w = I.wool;
  tmp.set(s); tmp[w + q * 5 + give]++; tmp[w + q * 5 + get]--; tmp[w + from * 5 + give]--; tmp[w + from * 5 + get]++; tmp[I.deals + from]++;
  const mine = value(tmp, q, W, R) - b, theirs = value(tmp, from, W, R, true) - m;
  if (points(s, from, R) - s[I.cards + from * T + HIDDEN] >= R.target - 2) return -1; // nobody feeds a player about to win
  return mine - 0.35 * theirs - 0.02;
}

// A number from 0 to 1 that depends on the position, without moving the game's dice
export const noise = (s, k = 0) => { let h = (s[I.rng] ^ Math.imul(k + 1, 0x9e3779b1) ^ Math.imul(s[I.step] + s[I.turns] * 7 + s[I.left] * 131 + s[I.offers] * 977, 0x85ebca6b)) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const HIDDEN_SHARE = 4 / 41, AVG = (W) => (8 * W.wolf + 5 * W.spring + 6 * W.dye + 5 * W.lamb + 3 * W.winter + 2 * W.adamastor + 4 * W.shield + 4 * W.metoo) / 37;
const DRAWN = (W) => (8 * W.wolf + 5 * W.spring + 6 * W.dye + 5 * W.lamb + 3 * W.winter + 2 * W.adamastor + 4 * W.hidden + 4 * W.shield + 4 * W.metoo) / 41;

export function ranked(s, W, R = RULES) { // every option with its score, best first
  const p = s[I.who], kind = s[I.kind], list = [];
  if (kind === K.PAY) return [{ o: cheapest(s, p, W, R), x: 0 }];
  if (kind === K.TRADE) { const g = tradeGain(s, p, s[I.cur], s[I.x], s[I.x + 1], W, R); return g > 0 ? [{ o: 1, x: g }, { o: 0, x: 0 }] : [{ o: 0, x: 0 }, { o: 1, x: g }]; }
  if (kind === K.SETUP) {
    for (const l of options(s, R)) list.push({ o: l, x: 0.4 * (5 - sheepIn(s, l)) + 0.3 * noise(s, l) + 0.1 * ((l - p + 5) % 5 === 0) });
    return list.sort((a, b) => b.x - a.x);
  }
  if (kind === K.SHIELD) return [{ o: 1, x: 1 }, { o: 0, x: 0 }];
  if (kind === K.METOO) { const worth = s[I.x + 1] >= 2 || cardsOf(s, p) >= R.handLimit; return worth ? [{ o: 1, x: 1 }, { o: 0, x: 0 }] : [{ o: 0, x: 1 }, { o: 1, x: 0 }]; }
  const now = kind === K.MAIN ? score(s, p, W, R) : 0;
  const own = kind === K.MAIN ? value(s, p, W, R) : 0, base = [], seen = [];
  let bestOffer = null;
  for (const o of options(s, R)) {
    const k = kind === K.MAIN ? Math.floor(o / 1000) : -1;
    if (k === A.END) { list.push({ o, x: 0 }); continue; }
    if (k === A.DRAW) { const left = Math.max(0.15, 1 - points(s, p, R) / R.target); let cost = 0;
      if (R.drawCost) { const i = I.wool + p * 5 + cheapest(s, p, W, R); tmp2.set(s); tmp2[i]--; cost = value(s, p, W, R) - value(tmp2, p, W, R); }
      list.push({ o, x: (cardsOf(s, p) >= R.handLimit ? 0.02 : R.draws * DRAWN(W) * (left * 0.7 + 0.3)) - cost }); continue; }
    if (k === A.OFFER) { // only offers that both sides would want; ties to the partner who is furthest behind
      const [, q, give, get] = decode(o), wp = I.wool + p * 5;
      if (seen[give * 5 + get] === undefined) { tmp2.set(s); tmp2[wp + give]--; tmp2[wp + get]++; tmp2[I.deals + p]++; seen[give * 5 + get] = value(tmp2, p, W, R) - own; }
      const mine = seen[give * 5 + get]; if (mine < 0.05 || (bestOffer && mine <= bestOffer.x)) continue;
      if (tradeGain(s, q, p, give, get, W, R, base[q] ??= value(s, q, W, R), own) > 0) bestOffer = { o, x: mine };
      continue;
    }
    list.push({ o, x: after(s, o, p, W, R) - now });
  }
  if (bestOffer) list.push(bestOffer);
  return list.sort((a, b) => b.x - a.x);
}
const tmp2 = new Int32Array(I.deals + 5);

export const choose = (s, W, R = RULES) => ranked(s, W, R)[0].o;

// Beginner: does the first useful thing they see, now and then something random
export function learner(s, W, R = RULES) {
  const os = ranked(s, W, R); return noise(s, 99) < 1 / 3 && s[I.kind] === K.MAIN ? os[Math.floor(noise(s, 7) * os.length)].o : os[0].o;
}

export function casual(s, W, R, r) {
  const os = ranked(s, W, R); return r() < 1 / 3 ? os[Math.floor(r() * os.length)].o : os[0].o;
}

// Obvious: always takes whatever gives the most right now, with no plan and no thought for the others
export function obvious(s, W, R = RULES) {
  const p = s[I.who], kind = s[I.kind]; if (kind !== K.MAIN) return choose(s, W, R);
  const have = (t) => 10 * points(t, p, R) + woolOf(t, p) + 0.6 * cardsOf(t, p) + 1.5 * flockOf(t, p), now = have(s);
  let best = A.END, m = 0.01;
  for (const o of options(s, R)) {
    const k = Math.floor(o / 1000); if (k === A.OFFER || k === A.FAIR || k === A.END) continue;
    buf.set(s); apply(buf, o, R);
    for (let g = 0; g < 20 && buf[I.win] < 0 && buf[I.kind] !== K.MAIN; g++) apply(buf, buf[I.kind] === K.PAY ? cheapest(buf, buf[I.who], W, R) : buf[I.kind] === K.SHIELD ? 1 : 0, R);
    const x = buf[I.cur] === p ? have(buf) - now : 0; if (x > m) { m = x; best = o; }
  }
  return best;
}

// What p doesn't know is dealt again: the others' cards and the next cards of the deck
export function imagine(s, p, seed) {
  const t = s.slice(); t[I.rng] = seed; const pool = new Array(T).fill(0), n = s[I.n]; let total = 0; const count = [];
  for (let k = 0; k < T; k++) { pool[k] = t[I.deck + k]; for (let q = 0; q < n; q++) if (q !== p) pool[k] += t[I.cards + q * T + k]; total += pool[k]; }
  for (let q = 0; q < n; q++) { count.push(cardsOf(s, q)); if (q !== p) for (let k = 0; k < T; k++) t[I.cards + q * T + k] = 0; }
  for (let q = 0; q < n; q++) if (q !== p) for (let i = 0; i < count[q]; i++) { let k = Math.floor(rand(t) * total), c = 0; while (k >= pool[c]) k -= pool[c++]; pool[c]--; total--; t[I.cards + q * T + c]++; }
  for (let k = 0; k < T; k++) t[I.deck + k] = pool[k];
  return t;
}

// Strong bot: plays each good option out many times, with sensible players, and keeps the one that wins most
export function expert(s, W, R, r, budget, stats) {
  const all = ranked(s, W, R); if (all.length === 1 || s[I.kind] === K.PAY || s[I.kind] === K.SETUP) return all[0].o;
  const top = all.slice(0, 7), per = Math.floor(budget / top.length), me = s[I.who], res = top.map(() => new Float64Array(per));
  for (let k = 0; k < per; k++) {
    const seed = Math.floor(r() * 2 ** 31), world = imagine(s, me, seed);
    top.forEach(({ o }, j) => { const t = world.slice(); apply(t, o, R); while (t[I.win] < 0) apply(t, choose(t, W, R), R); res[j][k] = t[I.win] === me ? 1 : 0; });
  }
  const tot = res.map((x) => x.reduce((a, b) => a + b, 0)); let b = 0; tot.forEach((x, j) => { if (x > tot[b]) b = j; });
  if (b) { const m = (tot[b] - tot[0]) / per; let q = 0; for (let k = 0; k < per; k++) q += (res[b][k] - res[0][k]) ** 2; if (m < 1.2 * Math.sqrt(Math.max(1e-9, q / per - m * m) / per)) b = 0; }
  if (stats && s[I.kind] === K.MAIN) { const z = [...tot].sort((a, b) => b - a); stats.push({ best: z[0] / per, second: z[1] / per, worst: z[z.length - 1] / per, changed: b > 0 }); }
  return top[b].o;
}
export { FAIR, code, hatsOf, woolOf, standing };
