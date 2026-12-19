// Beanies v2: the bots. Plain rules, no AI. They play exactly like the "sensible player" of the
// rules lab (sim/lab.mjs in the design repository), with the numbers tuned there.
import { RULES, spaceColours, routes, freeEdges, bloomers, woolTotal } from './engine.js';

const W = { side: 0.2136866944092926, next: 0.36434928108165643, bloom: 0.25979604278237084, oppNear: 0.3696285294562838, opp: 0.11886517090217186, stock: 0.11342815588797996 };
const K = RULES.woolPerHat;

// How far a player is from winning, in wool, and what each colour is worth to them now.
export function goal(p, bank) {
  const h = p.hats, w = p.wool;
  let d = 0, ok = true;
  for (let c = 0; c < 5; c++) if (!h[c]) { d += Math.max(0, K - w[c]); if (!bank[c]) ok = false; }
  let best = ok ? d : 99, five = -1;
  for (let c = 0; c < 5; c++) {
    const n = 5 - h[c];
    if (bank[c] >= n) { const x = Math.max(0, K * n - w[c]); if (x < best) { best = x; five = c; } }
  }
  const val = [0, 1, 2, 3, 4].map((c) => {
    if (best === 99) return bank[c] ? 0.6 : 0;
    if (five >= 0 ? c === five : !h[c] && w[c] < K) return 1;
    return bank[c] ? W.side : 0.1;
  });
  return { d: best, val, five };
}

// Colours reachable from each space with each number of steps, ignoring walls.
const reach = new WeakMap();
function reachable(board) {
  if (!reach.has(board)) {
    reach.set(board, board.spaces.map((s) => [1, 2, 3, 4, 5, 6].map((d) => {
      const set = new Set();
      for (const end of routes(board, [], -1, s.id, d, 0).keys()) for (const c of spaceColours(board.spaces[end])) set.add(c);
      return [...set];
    })));
  }
  return reach.get(board);
}

// What my next roll and the others' blooms may bring from here.
function outlook(board, pos, val) {
  const best = reachable(board)[pos].map((cs) => cs.reduce((m, c) => Math.max(m, val[c]), 0));
  let t = 0;
  for (const x of best) for (const y of best) t += Math.max(x, y);
  let o = W.next * t / 36;
  for (const c of spaceColours(board.spaces[pos])) o += W.bloom * val[c];
  return o;
}

export function cheapest(wool, val) {
  let k = -1;
  for (let c = 0; c < 5; c++) if (wool[c] > 0 && (k < 0 || val[c] < val[k] || (val[c] === val[k] && wool[c] > wool[k]))) k = c;
  return k;
}

function score(game, me, opt) {
  const ps = game.players.map((p) => ({ ...p, wool: p.wool.slice() }));
  const before = ps.map((p) => goal(p, game.bank).d), had = woolTotal(me);
  const my = ps[me.id];
  for (const o of opt.tolls) { const c = cheapest(my.wool, goal(my, game.bank).val); my.wool[c] -= 1; ps[o].wool[c] += 1; }
  my.pos = opt.end;
  if (opt.colour >= 0) my.wool[opt.colour] += 1;
  if (opt.bloom >= 0) for (const p of bloomers({ players: ps, board: game.board }, opt.bloom)) p.wool[opt.bloom] += 1;
  let x = 0;
  ps.forEach((p, i) => {
    const gain = before[i] - goal(p, game.bank).d;
    x += i === me.id ? gain : -gain * (before[i] <= 3 ? W.oppNear : W.opp);
  });
  return x + W.stock * (woolTotal(my) - had) + outlook(game.board, opt.end, goal(my, game.bank).val);
}

// Would `p` give 1 `give` for 1 `get` from `from`? Returns '' for yes, or the reason for no.
export function objection(game, p, from, give, get) {
  const mine = goal(p, game.bank), theirs = goal(from, game.bank);
  if (theirs.d <= 1) return 'you are too close to winning';
  if (mine.d <= 1) return 'is almost there, keeps everything';
  if (mine.val[give] === 1) return 'needs that wool';
  if (mine.val[get] !== 1) return "doesn't need yours";
  return '';
}

const names = (ps, me) => {
  const n = ps.map((p) => (p === me ? 'me' : p.name === 'You' ? 'you' : p.name));
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0];
};

export class BotAgent {
  constructor(game) { this.game = game; this.colour = null; }

  async choosePlay({ me, dice, options }) {
    const g = this.game, all = [];
    for (const die of dice[0] === dice[1] ? [0] : [0, 1]) {
      const left = dice[1 - die];
      for (const [end, r] of options[die]) {
        const cs = spaceColours(g.board.spaces[end]);
        for (const colour of cs.length ? cs : [-1]) all.push({ die, end, tolls: r.tolls, colour, bloom: left <= 5 ? left - 1 : -1 });
      }
    }
    let best = null, top = -1e9;
    for (const o of all) { const x = score(g, me, o); if (x > top) { top = x; best = o; } }
    this.colour = best.colour;
    const land = best.colour >= 0 ? `for [c${best.colour}]` : 'to the shortcut';
    let gift = 'the 6 blooms nothing';
    if (best.bloom >= 0) {
      const after = { board: g.board, players: g.players.map((p) => (p === me ? { ...p, pos: best.end, self: true } : p)) };
      const who = bloomers(after, best.bloom).map((p) => (p.self ? me : p));
      gift = who.length ? `the ${best.bloom + 1} gives [c${best.bloom}] to ${names(who, me)}` : `the ${best.bloom + 1} gives nobody anything`;
    }
    await g.say('think', { player: me, text: `I move ${dice[best.die]} ${land}; ${gift}.` });
    return { die: best.die, end: best.end };
  }

  chooseColour({ colours }) { return colours.includes(this.colour) ? this.colour : colours[0]; }

  chooseToll({ me }) { return cheapest(me.wool, goal(me, this.game.bank).val); }

  // puts the wall where it is in the way of the most opponents
  chooseWall({ me }) {
    const g = this.game, dist = g.players.map((p) => {
      const d = { [p.pos]: 0 }, q = [p.pos];
      for (const c of q) for (const n of g.board.adj[c]) if (d[n] === undefined) { d[n] = d[c] + 1; q.push(n); }
      return d;
    });
    let best = null, top = -1;
    for (const id of freeEdges(g)) {
      const e = g.board.edges[id];
      let x = 0;
      for (const p of g.players) if (p !== me) { const d = Math.min(dist[p.id][e.a], dist[p.id][e.b]); if (d <= 5) x += (6 - d) / 6; }
      if (x > top) { top = x; best = id; }
    }
    return best;
  }

  // a swap that helps both, with the partner furthest from winning
  chooseTrade({ me, refused }) {
    const g = this.game, mine = goal(me, g.bank);
    let best = null;
    for (const p of g.players) {
      if (p === me || refused.some((o) => o.partner === p.id)) continue;
      const d = goal(p, g.bank).d;
      for (let get = 0; get < 5; get++) for (let give = 0; give < 5; give++) {
        if (get === give || mine.val[get] !== 1 || mine.val[give] === 1 || !p.wool[get] || !me.wool[give]) continue;
        if (objection(g, p, me, get, give)) continue;
        if (!best || d > best.d) best = { partner: p.id, give, get, d };
      }
    }
    return best;
  }

  acceptTrade({ me, from, give, get }) { return !objection(this.game, me, from, give, get); }
}
