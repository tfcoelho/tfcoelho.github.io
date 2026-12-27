// Beanies v3: what happened in one game, worked out again from its seed and its decisions.
// The online prototype saves every finished game this way, and its dashboard shows the result.
import { RULES, CARDS, GOLD, VERSION, I, K, A, FAIR, create, apply, options, decode, points, hatsOf, woolOf, flockOf } from './engine.js';
import { W0, ranked } from './bots.js';

const T = CARDS.length, COL = ['red', 'blue', 'yellow', 'green', 'purple'], CARD = ['Wolf', 'Spring', 'Dye', 'Lamb', 'Winter', 'Adamastor', 'Hidden beanie', 'Shield', 'Me too'];
const HIDDEN_SHARE = RULES.deck[6] / RULES.deck.reduce((a, b) => a + b, 0);
export const LUCK = { wool: 0.25, card: 0.3 }; // what a wool and a card are worth, in points, roughly
const r1 = (x) => Math.round(10 * x) / 10;

// A decision in a few words, as seen by the player who makes it
export function describe(s, o, names) {
  const [k, x, y, z] = decode(o), nm = (q) => names[q];
  switch (k) {
    case A.END: return s[I.left] ? `end the turn with ${s[I.left]} action${s[I.left] > 1 ? 's' : ''} left` : 'end the turn';
    case A.SHEAR: return `shear ${COL[x]}`;
    case A.SHEEP: return `add a sheep in ${COL[x]}`;
    case A.KNIT: return `knit a ${COL[x]} hat`;
    case A.PAWN: { const q = x * 5 + y; return q === FAIR ? 'go to the fair' : `${q < 5 ? 'guard' : 'raid'} ${COL[q % 5]}`; }
    case A.DRAW: return 'draw 2 cards';
    case A.FAIR: return `swap ${COL[y]} for ${COL[z]} at the fair`;
    case A.OFFER: return `offer ${nm(x)} ${COL[y]} for ${COL[z]}`;
    case A.WOLF: return `play Wolf in ${COL[x]} on ${nm(y)}`;
    case A.SPRING: return `play Spring in ${COL[x]}`;
    case A.DYE: return `play Dye: ${COL[y]} into ${COL[z]}`;
    case A.LAMB: return `play Lamb in ${COL[x]}`;
    case A.WINTER: return `play Winter on ${COL[x]}`;
    case A.ADAMASTOR: return `play Adamastor: ${COL[y]} hat from ${nm(x)}`;
  }
  return '?';
}

// rec: { seed, n, names, humans: seats played by people, d: every decision in order }
export function analyse(rec) {
  const n = rec.n, R = { ...RULES, n }, s = create(rec.seed, R), names = rec.names, humans = rec.humans || [];
  const P = Array.from({ length: n }, () => ({
    rolled: [0, 0, 0, 0, 0, 0], growWool: 0, growExpected: 0, sixes: 0, sixesExpected: 0, drawn: 0, hiddenDrawn: 0,
    fromOwnShears: 0, fromOthersShears: 0, fromRaids: 0, fromCards: 0, guardBonus: 0, lostToRaids: 0, lostToCards: 0, hatsLost: 0,
    robbed: 0, raids: 0, shears: 0, trades: 0, refused: 0, shields: 0, acts: {}, decisions: 0, agree: 0, loss: 0, moments: [],
  }));
  const dice = [0, 0, 0, 0, 0, 0], byRound = [], golds = []; let i = 0, last = 0;
  const snap = () => byRound.push(Array.from({ length: n }, (_, p) => points(s, p, R)));
  const say = (type, d) => {
    const p = d.p;
    if (type === 'turn' && d.round !== last) { last = d.round; snap(); }
    if (type === 'roll') for (const f of d.dice) {
      dice[f - 1]++; P[p].rolled[f - 1]++; P[p].sixesExpected += 1 / 6; if (f === 6) P[p].sixes++;
      for (let q = 0; q < n; q++) { let all = 0; for (let l = 0; l < 5; l++) all += s[I.sheep + q * 5 + l]; P[q].growExpected += all / 6; if (f < 6) P[q].growWool += s[I.sheep + q * 5 + f - 1]; }
    }
    if (type === 'shear') {
      P[p].shears++;
      d.got.forEach((g, q) => {
        const own = q === d.raider ? g - d.loot : g;
        if (own > 0) { if (q === p) P[q].fromOwnShears += own; else P[q].fromOthersShears += own; }
        if (q === d.guard && own > 0) P[q].guardBonus += R.guardBonus;
        if (d.lost[q]) { P[q].lostToRaids += d.lost[q]; P[q].robbed++; }
      });
      if (d.raider >= 0) { P[d.raider].fromRaids += d.loot; P[d.raider].raids++; }
    }
    if (type === 'stolen' && d.took.length) { P[p].fromCards += d.took.length; P[d.q].lostToCards += d.took.length; P[d.q].robbed++; if (s[I.x + 5] === 0) P[p].raids++; }
    if (type === 'hatstolen') { P[d.q].hatsLost++; P[d.q].robbed++; }
    if (type === 'metoo') P[p].fromCards += d.g;
    if (type === 'draw') { P[p].drawn++; if (d.t === 6) P[p].hiddenDrawn++; }
    if (type === 'trade') { P[p].trades++; P[d.q].trades++; }
    if (type === 'fair') P[p].trades++;
    if (type === 'refused') P[p].refused++;
    if (type === 'shield') P[p].shields++;
    if (type === 'gold') golds.push({ round: s[I.round], p, g: d.g, from: d.from });
  };
  while (s[I.win] < 0) {
    if (i >= rec.d.length) throw new Error('The game stops before anyone wins');
    const p = s[I.who], kind = s[I.kind], o = rec.d[i++];
    if (!options(s, R).includes(o)) throw new Error(`Decision ${i} isn't allowed here`);
    if (kind === K.MAIN) {
      const k = Object.keys(A)[Math.floor(o / 1000)]; P[p].acts[k] = (P[p].acts[k] || 0) + 1;
      if (humans.includes(p)) { // what the bot would do in your place, and how much better it thinks that is
        const rk = ranked(s.slice(), W0, R), best = rk[0], mine = rk.find((x) => x.o === o);
        if (mine) {
          const loss = Math.max(0, best.x - mine.x); P[p].decisions++; if (o === best.o || loss < 0.02) P[p].agree++; P[p].loss += loss;
          if (loss >= 0.15) P[p].moments.push({ round: s[I.round], loss: Math.round(loss * 100) / 100, did: describe(s, o, names), bot: describe(s, best.o, names) });
        }
      }
    }
    apply(s, o, R, say);
  }
  snap();
  const pts = Array.from({ length: n }, (_, p) => points(s, p, R)), win = s[I.win];
  const order = Array.from({ length: n }, (_, p) => p).sort((a, b) => (b === win) - (a === win) || pts[b] - pts[a] || woolOf(s, b) - woolOf(s, a));
  const players = P.map((x, p) => {
    const luckWool = x.growWool - x.growExpected, luckHidden = x.hiddenDrawn - x.drawn * HIDDEN_SHARE, luckCards = x.sixes - x.sixesExpected;
    return {
      name: names[p], human: humans.includes(p), place: order.indexOf(p) + 1, points: pts[p], hats: Array.from({ length: 5 }, (_, c) => s[I.hats + p * 5 + c]), hidden: s[I.cards + p * T + 6],
      golds: GOLD.filter((_, g) => s[I.gold + g] === p), sheep: flockOf(s, p), wool: woolOf(s, p), rolled: x.rolled,
      income: { ownShears: x.fromOwnShears, othersShears: x.fromOthersShears, raids: x.fromRaids, cards: x.fromCards, guard: x.guardBonus },
      robbed: { times: x.robbed, raidWool: x.lostToRaids, cardWool: x.lostToCards, hats: x.hatsLost },
      raids: x.raids, shears: x.shears, trades: x.trades, refused: x.refused, shields: x.shields, drawn: x.drawn, hiddenDrawn: x.hiddenDrawn, sixes: x.sixes, acts: x.acts,
      luck: { wool: r1(luckWool), hidden: r1(luckHidden), cards: r1(luckCards), points: r1(luckWool * LUCK.wool + luckHidden + luckCards * LUCK.card) },
      skill: x.decisions ? { decisions: x.decisions, agree: Math.round(100 * x.agree / x.decisions), loss: r1(x.loss), moments: x.moments.sort((a, b) => b.loss - a.loss).slice(0, 5) } : null,
    };
  });
  return { version: VERSION, rounds: s[I.round], turns: s[I.turns], winner: win, timeUp: !!s[I.done], dice, byRound, golds, players, verdict: verdict(players, win) };
}

// Was it luck? Compares the winner's luck, in points, with how far ahead they finished
export function verdict(players, win) {
  const w = players[win], rest = players.filter((_, p) => p !== win), second = rest.reduce((a, b) => (b.points > a.points ? b : a));
  const margin = w.points - second.points, edge = r1(w.luck.points - rest.reduce((a, b) => a + b.luck.points, 0) / rest.length);
  const kind = edge >= margin + 1 ? 'luck' : edge > 0.5 ? 'both' : 'play';
  return { kind, margin, edge, second: players.indexOf(second) };
}
