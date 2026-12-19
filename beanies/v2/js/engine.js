// Beanies v2, "knit the hats": rules engine. No DOM here, so it also runs in Node.
// A proposal to playtest, not the agreed rules of the game.
import { COLORS, spaceColours, hatTotal, colourCount, hasSet, seeded } from '../../js/engine.js';

export { COLORS, spaceColours, hatTotal, colourCount, hasSet, seeded };

export const RULES = {
  rounds: 20, // a safety limit; games usually end around round 6
  hatsPerColour: 7, // starting hats included
  woolPerHat: 4,
  startWool: [0, 1, 1, 2, 2], // by turn order, because going first helps
  offersPerTurn: 3, // how many refusals you may collect; only one trade can succeed
};

export const woolTotal = (p) => p.wool.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- board

// Ids: outer ring 0-39 (corner k = 8k), inner ring 40-49 (crossing k = 40+2k), link k = 50+k.
const OUT = 8, INN = 2, O = 5 * OUT, I = 5 * INN;

export function buildBoard() {
  const R = 11.2, r = 5.2, spaces = [];
  const vertex = (rad, k) => { const a = (-90 + 72 * k) * Math.PI / 180; return { x: rad * Math.cos(a), y: rad * Math.sin(a) }; };
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const ring = (name, rad, per) => {
    for (let i = 0; i < 5 * per; i++) {
      const k = Math.floor(i / per), j = i % per, id = spaces.length;
      const pos = lerp(vertex(rad, k), vertex(rad, (k + 1) % 5), j / per);
      if (j === 0) spaces.push({ id, kind: 'node', ring: name, biomes: [(k + 4) % 5, k], pos, label: k });
      else spaces.push({ id, kind: 'side', ring: name, biome: k, pos });
    }
  };
  ring('outer', R, OUT);
  ring('inner', r, INN);
  for (let k = 0; k < 5; k++) spaces.push({ id: O + I + k, kind: 'link', ring: 'link', link: k, pos: lerp(vertex(R, k), vertex(r, k), 0.5) });

  const adj = spaces.map(() => []), edges = [], index = new Map();
  const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const add = (a, b) => { index.set(key(a, b), edges.length); edges.push({ id: edges.length, a, b }); adj[a].push(b); adj[b].push(a); };
  for (let i = 0; i < O; i++) add(i, (i + 1) % O);
  for (let i = 0; i < I; i++) add(O + i, O + ((i + 1) % I));
  for (let k = 0; k < 5; k++) { add(OUT * k, O + I + k); add(O + I + k, O + INN * k); }
  return { spaces, adj, edges, edgeOf: (a, b) => index.get(key(a, b)) };
}

export const homeSpace = (biome) => OUT * biome + OUT / 2;

// All exact-length routes with no U-turns: Map(end -> { path, tolls }), tolls being the owners of
// the walls crossed. Each end keeps the route with the fewest tolls; you can't cross more walls than
// you can pay for.
export function routes(board, walls, me, from, steps, purse) {
  const out = new Map();
  const go = (cur, prev, left, path, tolls) => {
    if (!left) {
      const old = out.get(cur);
      if (!old || old.tolls.length > tolls.length) out.set(cur, { path, tolls });
      return;
    }
    for (const n of board.adj[cur]) {
      if (n === prev) continue;
      const owner = walls.indexOf(board.edgeOf(cur, n));
      const t = owner >= 0 && owner !== me ? [...tolls, owner] : tolls;
      if (t.length <= purse) go(n, cur, left - 1, [...path, n], t);
    }
  };
  go(from, -1, steps, [from], []);
  if (!out.size) out.set(from, { path: [from], tolls: [] }); // walled in and broke: stay put
  return out;
}

// Who gets wool when a biome blooms: everyone standing in it and everyone who owns a hat of it.
export function bloomers(game, biome) {
  return game.players.filter((p) => spaceColours(game.board.spaces[p.pos]).includes(biome) || p.hats[biome] > 0);
}

export const freeEdges = (game) => game.board.edges.map((e) => e.id).filter((e) => !game.walls.includes(e));

// ---------------------------------------------------------------- the game

// agents[i] must implement (all may be async):
//   beforeRoll(ctx)     optional, for a human to click the dice
//   choosePlay(ctx)     -> { die: 0 | 1, end }   ctx.options[die] = routes for that die
//   chooseColour(ctx)   -> one of ctx.colours (wool on a crossroads)
//   chooseToll(ctx)     -> a colour to pay ctx.owner with
//   chooseWall(ctx)     -> edge id for your own wall
//   chooseTrade(ctx)    -> null | { partner, give, get }   ctx.refused = offers turned down this turn
//   acceptTrade(ctx)    -> boolean   ctx.from offers you 1 ctx.get and wants 1 ctx.give
export class Game {
  constructor({ names, isBot, rng = Math.random, view = null, firstPlayer = null, walls = false }) {
    this.rng = rng;
    this.board = buildBoard();
    this.view = view;
    this.withWalls = walls;
    this.players = names.map((name, i) => ({
      id: i, name, isBot: isBot[i], home: i, pos: homeSpace(i),
      hats: [0, 0, 0, 0, 0], wool: [0, 0, 0, 0, 0],
      got: { land: 0, own: 0, others: 0, trades: 0, tolls: 0 },
    }));
    this.bank = COLORS.map(() => RULES.hatsPerColour - 1);
    for (const p of this.players) p.hats[p.home] = 1;
    this.first = firstPlayer ?? Math.floor(rng() * 5);
    for (const p of this.players) for (let k = 0; k < RULES.startWool[this.seatOrder(p.id)]; k++) p.wool[(p.home + 1 + k) % 5] += 1;
    // each wall starts on its owner's corner, at the entrance of the shortcut
    this.walls = this.players.map((p) => (walls ? this.board.edgeOf(OUT * p.id, O + I + p.id) : null));
    this.deck = []; // the board views expect one
    this.round = 1;
    this.current = this.first;
    this.winner = null;
    this.winReason = '';
    this.turns = 0;
    this.stopped = false;
  }

  seatOrder(i) { return (i - this.first + 5) % 5; }

  ctx(p, extra = {}) { return { game: this, me: p, ...extra }; }

  async say(type, data = {}) { if (this.view) await this.view.event(type, data); }

  async run(agents) {
    this.agents = agents;
    await this.say('start');
    while (!this.winner && !this.stopped) {
      await this.turn(this.players[this.current]);
      if (this.winner || this.stopped) break;
      this.current = (this.current + 1) % 5;
      if (this.current === this.first) {
        if (this.round >= RULES.rounds) { this.endOnPoints(); break; }
        this.round += 1;
        await this.say('round', { round: this.round });
      }
    }
    await this.say('end', { winner: this.winner, reason: this.winReason });
    return this.winner;
  }

  endOnPoints() {
    const better = (a, b) => hatTotal(b) - hatTotal(a) || colourCount(b) - colourCount(a) || woolTotal(b) - woolTotal(a) || this.seatOrder(b.id) - this.seatOrder(a.id);
    this.winner = [...this.players].sort(better)[0];
    this.winReason = `the most hats after round ${RULES.rounds}`;
  }

  async turn(p) {
    this.turns += 1;
    const agent = this.agents[p.id];
    await this.say('turn', { player: p });

    // 1. two dice: one moves you, the other one blooms
    if (agent.beforeRoll) await agent.beforeRoll(this.ctx(p));
    const dice = [1 + Math.floor(this.rng() * 6), 1 + Math.floor(this.rng() * 6)];
    await this.say('roll', { player: p, dice });
    const options = dice.map((d) => routes(this.board, this.walls, p.id, p.pos, d, woolTotal(p)));
    const play = await agent.choosePlay(this.ctx(p, { dice, options }));
    const die = play.die === 1 ? 1 : 0, left = dice[1 - die];
    const route = options[die].get(play.end) || [...options[die].values()][0];
    await this.say('choose', { player: p, dice, die });

    // 2. move, paying the owner of every wall you cross
    for (const o of route.tolls) {
      const colours = COLORS.map((_, c) => c).filter((c) => p.wool[c] > 0);
      let c = colours.length > 1 ? await agent.chooseToll(this.ctx(p, { colours, owner: this.players[o] })) : colours[0];
      if (!colours.includes(c)) c = colours[0];
      p.wool[c] -= 1; this.players[o].wool[c] += 1; this.players[o].got.tolls += 1;
      await this.say('toll', { player: p, owner: this.players[o], colour: c });
    }
    p.pos = route.path[route.path.length - 1];
    await this.say('move', { player: p, path: route.path });

    // 3. wool where you land
    const colours = spaceColours(this.board.spaces[p.pos]);
    if (colours.length) {
      let c = colours.length > 1 ? await agent.chooseColour(this.ctx(p, { colours, left })) : colours[0];
      if (!colours.includes(c)) c = colours[0];
      p.wool[c] += 1; p.got.land += 1;
      await this.say('wool', { player: p, colour: c });
    } else await this.say('nowool', { player: p });

    // 4. the other die blooms; on a 6 nothing does, and you move your wall if you play with walls
    if (left <= 5) {
      const who = bloomers(this, left - 1);
      for (const q of who) { q.wool[left - 1] += 1; q.got[q === p ? 'own' : 'others'] += 1; }
      await this.say('bloom', { player: p, colour: left - 1, who });
    } else {
      await this.say('nobloom', { player: p });
      if (this.withWalls) {
        const e = await agent.chooseWall(this.ctx(p));
        if (freeEdges(this).includes(e)) { this.walls[p.id] = e; await this.say('wall', { player: p, edge: e }); }
      }
    }

    // 5. one trade, 1 wool for 1 wool
    const refused = [];
    while (refused.length < RULES.offersPerTurn) {
      const o = await agent.chooseTrade(this.ctx(p, { refused }));
      const q = o && this.players[o.partner];
      if (!q || q === p || o.give === o.get || !p.wool[o.give] || !q.wool[o.get]) break;
      await this.say('offer', { player: p, partner: q, give: o.give, get: o.get });
      if (await this.agents[q.id].acceptTrade(this.ctx(q, { from: p, give: o.get, get: o.give }))) {
        p.wool[o.give] -= 1; q.wool[o.give] += 1; q.wool[o.get] -= 1; p.wool[o.get] += 1;
        p.got.trades += 1; q.got.trades += 1;
        await this.say('trade', { player: p, partner: q, give: o.give, get: o.get });
        break;
      }
      refused.push(o);
      await this.say('refused', { player: p, partner: q, give: o.give, get: o.get });
    }

    // 6. knit: 4 wool of a colour make a hat
    for (let c = 0; c < 5; c++) {
      while (p.wool[c] >= RULES.woolPerHat && this.bank[c] > 0) {
        p.wool[c] -= RULES.woolPerHat; this.bank[c] -= 1; p.hats[c] += 1;
        await this.say('knit', { player: p, colour: c });
      }
    }
    if (hasSet(p)) {
      this.winner = p;
      this.winReason = colourCount(p) === 5 ? 'one hat of each colour' : `five ${COLORS[p.hats.findIndex((h) => h >= 5)].name} hats`;
    }
  }
}
