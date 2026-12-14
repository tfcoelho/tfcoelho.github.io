// Beanies: rules engine. No DOM here, so it also runs in Node for headless tests.

export const COLORS = [
  { key: 'red', name: 'red', hex: '#e2574c' },
  { key: 'blue', name: 'blue', hex: '#3d7fd9' },
  { key: 'yellow', name: 'yellow', hex: '#f1c232' },
  { key: 'green', name: 'green', hex: '#3fae5e' },
  { key: 'purple', name: 'purple', hex: '#9160cf' },
];

export const RULES = {
  rounds: 10,
  hatsPerColour: 7, // starting hats included
  handLimit: 3,
  deck: { hat: 14, fairWind: 16, dropAnchor: 12, crossWall: 3, shield: 2, adamastor: 2 },
};

export const CARD_INFO = {
  hat: { name: 'Hat card', text: 'Take the hat of the biome you are on. On a crossroads, choose either colour.' },
  fairWind: { name: 'Fair wind', text: 'After rolling: add or take 1 from your roll. Never below 1.' },
  dropAnchor: { name: 'Drop anchor', text: "Don't move. Draw here." },
  crossWall: { name: 'Cross a wall', text: 'Cross one wall during this move.' },
  shield: { name: 'Shield', text: 'When an Adamastor is played against you, cancel it.' },
  adamastor: { name: 'Adamastor', text: 'Take one hat of your choice from any player, never their last hat.' },
};

// ---------------------------------------------------------------- board

// Ids: outer ring 0-29 (corner k = 6k), inner ring 30-44 (crossing k = 30+3k),
// link k = 45+2k (next to the corner) and 46+2k (next to the crossing).
export function buildBoard() {
  const spaces = [];
  const R = 10, r = 5;
  const ang = (k) => (-90 + 72 * k) * Math.PI / 180;
  const outerV = (k) => ({ x: R * Math.cos(ang(k)), y: R * Math.sin(ang(k)) });
  const innerV = (k) => ({ x: r * Math.cos(ang(k)), y: r * Math.sin(ang(k)) });
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

  for (let i = 0; i < 30; i++) {
    const k = Math.floor(i / 6), j = i % 6;
    const pos = lerp(outerV(k), outerV((k + 1) % 5), j / 6);
    if (j === 0) spaces.push({ id: i, kind: 'node', ring: 'outer', biomes: [(k + 4) % 5, k], pos, label: k });
    else spaces.push({ id: i, kind: 'side', ring: 'outer', biome: k, pos });
  }
  for (let i = 0; i < 15; i++) {
    const k = Math.floor(i / 3), j = i % 3;
    const pos = lerp(innerV(k), innerV((k + 1) % 5), j / 3);
    if (j === 0) spaces.push({ id: 30 + i, kind: 'node', ring: 'inner', biomes: [(k + 4) % 5, k], pos, label: k });
    else spaces.push({ id: 30 + i, kind: 'side', ring: 'inner', biome: k, pos });
  }
  for (let k = 0; k < 5; k++) {
    spaces.push({ id: 45 + 2 * k, kind: 'link', ring: 'link', link: k, pos: lerp(outerV(k), innerV(k), 1 / 3) });
    spaces.push({ id: 46 + 2 * k, kind: 'link', ring: 'link', link: k, pos: lerp(outerV(k), innerV(k), 2 / 3) });
  }

  const adj = spaces.map(() => []);
  const edges = [];
  const edgeIndex = new Map();
  const addEdge = (a, b, stretch) => {
    const id = edges.length;
    edges.push({ id, a, b, stretch });
    edgeIndex.set(a < b ? `${a}-${b}` : `${b}-${a}`, id);
    adj[a].push(b); adj[b].push(a);
  };
  for (let i = 0; i < 30; i++) addEdge(i, (i + 1) % 30, `O${Math.floor(i / 6)}`);
  for (let i = 0; i < 15; i++) addEdge(30 + i, 30 + ((i + 1) % 15), `I${Math.floor(i / 3)}`);
  for (let k = 0; k < 5; k++) {
    addEdge(6 * k, 45 + 2 * k, `L${k}`);
    addEdge(45 + 2 * k, 46 + 2 * k, `L${k}`);
    addEdge(46 + 2 * k, 30 + 3 * k, `L${k}`);
  }
  const edgeOf = (a, b) => edgeIndex.get(a < b ? `${a}-${b}` : `${b}-${a}`);
  return { spaces, adj, edges, edgeOf };
}

export function homeSpace(biome) { return 6 * biome + 3; }

// Colours a player may take a hat of on this space ([] = no card here).
export function spaceColours(space) {
  if (space.kind === 'side') return [space.biome];
  if (space.kind === 'node') return space.biomes;
  return [];
}

export function describeSpace(board, id) {
  const s = board.spaces[id];
  const c = (k) => COLORS[k].name;
  if (s.kind === 'side') return `a ${c(s.biome)} space on the ${s.ring} ring`;
  if (s.kind === 'node') return `the ${c(s.biomes[0])}/${c(s.biomes[1])} ${s.ring === 'outer' ? 'corner' : 'crossroads'}`;
  return `a grey link space`;
}

// All exact-length routes with no U-turns. Returns Map(end -> path) (path includes start).
export function routes(board, walls, from, steps, crossings = 0) {
  const out = new Map();
  const dfs = (cur, prev, left, cross, path) => {
    if (left === 0) { if (!out.has(cur)) out.set(cur, path.slice()); return; }
    for (const n of board.adj[cur]) {
      if (n === prev) continue;
      const e = board.edgeOf(cur, n);
      let c = cross;
      if (walls.includes(e)) { if (c <= 0) continue; c -= 1; }
      path.push(n); dfs(n, cur, left - 1, c, path); path.pop();
    }
  };
  dfs(from, -1, steps, crossings, [from]);
  return out;
}

// Fallback (should never happen with two walls on different stretches): furthest reachable.
export function fallbackRoutes(board, walls, from, steps) {
  for (let s = steps - 1; s >= 0; s--) {
    const r = routes(board, walls, from, s);
    if (r.size) return r;
  }
  return new Map([[from, [from]]]);
}

// Shortest distance (ignoring the no-U-turn rule) from a space to every space, respecting walls.
export function distances(board, walls, from) {
  const d = new Array(board.spaces.length).fill(Infinity);
  d[from] = 0;
  const q = [from];
  while (q.length) {
    const cur = q.shift();
    for (const n of board.adj[cur]) {
      if (walls.includes(board.edgeOf(cur, n))) continue;
      if (d[n] === Infinity) { d[n] = d[cur] + 1; q.push(n); }
    }
  }
  return d;
}

export function legalWallEdges(board, walls, movingIdx) {
  const other = walls[1 - movingIdx];
  const otherStretch = other == null ? null : board.edges[other].stretch;
  return board.edges
    .filter((e) => e.id !== walls[movingIdx] && e.id !== other && e.stretch !== otherStretch)
    .map((e) => e.id);
}

// ---------------------------------------------------------------- players and sets

export function hatTotal(p) { return p.hats.reduce((a, b) => a + b, 0); }
export function colourCount(p) { return p.hats.filter((h) => h > 0).length; }
export function hasSet(p) { return colourCount(p) === 5 || p.hats.some((h) => h >= 5); }
export function remaining(p) {
  const each = 5 - colourCount(p);
  const five = 5 - Math.max(...p.hats);
  return Math.min(each, five);
}

// Small seeded random generator, so two browsers can play the same game.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(a, rng = Math.random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newDeck(rng) {
  const d = [];
  for (const [type, n] of Object.entries(RULES.deck)) for (let i = 0; i < n; i++) d.push(type);
  return shuffle(d, rng);
}

// ---------------------------------------------------------------- the game

// agents[i] must implement:
//   async startTurn(ctx)            -> optional, for thinking out loud
//   async chooseCard(ctx)           -> null | { index, delta?, target?, colour? }
//   async chooseMove(ctx)           -> end space id (one of ctx.options keys)
//   async chooseWall(ctx)           -> { wall, edge }
//   async chooseColour(ctx)         -> colour index (from ctx.colours)
//   async chooseDiscard(ctx)        -> hand index
//   async useShield(ctx)            -> boolean
// view (optional) is awaited for animation and narration: see NullView.
export class NullView {
  async event() {}
}

export class Game {
  constructor({ names, isBot, rng = Math.random, view = new NullView(), firstPlayer = null }) {
    this.rng = rng;
    this.board = buildBoard();
    this.view = view;
    this.players = names.map((name, i) => ({
      id: i, name, isBot: isBot[i], home: i, pos: homeSpace(i),
      hats: [0, 0, 0, 0, 0], hand: [], pendingWin: false,
      drawn: { hat: 0, fairWind: 0, dropAnchor: 0, crossWall: 0, shield: 0, adamastor: 0 },
      played: { fairWind: 0, dropAnchor: 0, crossWall: 0, shield: 0, adamastor: 0 },
    }));
    this.bank = COLORS.map(() => RULES.hatsPerColour);
    for (const p of this.players) { p.hats[p.home] = 1; this.bank[p.home] -= 1; }
    this.deck = newDeck(rng);
    this.discard = [];
    this.walls = [null, null];
    this.round = 1;
    this.first = firstPlayer ?? Math.floor(rng() * this.players.length);
    this.current = this.first;
    this.winner = null;
    this.winReason = '';
    this.turns = 0;
    this.stopped = false;
  }

  seatOrder(i) { return (i - this.first + this.players.length) % this.players.length; }

  ctx(p, extra = {}) { return { game: this, board: this.board, me: p, ...extra }; }

  async say(type, data) { if (this.view) await this.view.event(type, data); }

  drawCard() {
    if (!this.deck.length) {
      this.deck = shuffle(this.discard, this.rng);
      this.discard = [];
      if (!this.deck.length) return null;
    }
    return this.deck.pop();
  }

  async run(agents) {
    this.agents = agents;
    await this.say('start', {});
    while (!this.winner && !this.stopped) {
      await this.turn(this.players[this.current]);
      if (this.winner || this.stopped) break;
      this.current = (this.current + 1) % this.players.length;
      if (this.current === this.first) {
        if (this.round >= RULES.rounds) { await this.endOnPoints(); break; }
        this.round += 1;
        await this.say('round', { round: this.round });
      }
    }
    await this.say('end', { winner: this.winner, reason: this.winReason });
    return this.winner;
  }

  async win(p, reason) {
    this.winner = p;
    this.winReason = reason;
  }

  async endOnPoints() {
    const holders = this.players.filter(hasSet);
    const better = (a, b) =>
      hatTotal(a) - hatTotal(b) || colourCount(a) - colourCount(b) || this.seatOrder(a.id) - this.seatOrder(b.id);
    if (holders.length) {
      const w = holders.sort((a, b) => better(b, a))[0];
      return this.win(w, `holds a set after round ${RULES.rounds}`);
    }
    const w = [...this.players].sort((a, b) => better(b, a))[0];
    return this.win(w, `the most hats after round ${RULES.rounds} (${hatTotal(w)})`);
  }

  async turn(p) {
    this.turns += 1;
    const agent = this.agents[p.id];
    await this.say('turn', { player: p });

    if (p.pendingWin) {
      p.pendingWin = false;
      if (hasSet(p)) {
        await this.say('beanies', { player: p, confirmed: true });
        return this.win(p, 'still held the stolen set at the start of the turn: Beanies!');
      }
    }

    if (agent.beforeRoll) await agent.beforeRoll(this.ctx(p));
    const face = 1 + Math.floor(this.rng() * 6);
    await this.say('roll', { player: p, face });
    if (agent.startTurn) await agent.startTurn(this.ctx(p, { face }));

    // card window: after rolling, before moving
    let steps = face, crossings = 0, anchored = false;
    const choice = await agent.chooseCard(this.ctx(p, { face }));
    if (choice && p.hand[choice.index]) {
      const type = p.hand[choice.index];
      p.hand.splice(choice.index, 1);
      p.played[type] += 1;
      this.discard.push(type);
      await this.say('play', { player: p, card: type, choice });
      if (type === 'fairWind') steps = Math.max(1, face + (choice.delta || 0));
      if (type === 'crossWall') crossings = 1;
      if (type === 'dropAnchor') anchored = true;
      if (type === 'adamastor') {
        const t = this.players[choice.target];
        const target = t;
        let blocked = false;
        const si = target.hand.indexOf('shield');
        if (si >= 0) {
          const use = await this.agents[target.id].useShield(this.ctx(target, { attacker: p, colour: choice.colour }));
          if (use) {
            target.hand.splice(si, 1);
            target.played.shield += 1;
            this.discard.push('shield');
            blocked = true;
            await this.say('shield', { player: target, attacker: p });
          }
        }
        if (!blocked && target.hats[choice.colour] > 0 && hatTotal(target) > 1) {
          target.hats[choice.colour] -= 1;
          p.hats[choice.colour] += 1;
          await this.say('steal', { player: p, target, colour: choice.colour });
          if (hasSet(p)) {
            p.pendingWin = true;
            await this.say('beanies', { player: p, confirmed: false });
          }
        }
      }
    }

    // move
    if (!anchored) {
      let options = routes(this.board, this.walls, p.pos, steps, crossings);
      if (!options.size) options = fallbackRoutes(this.board, this.walls, p.pos, steps);
      const end = await agent.chooseMove(this.ctx(p, { face, steps, options }));
      const path = options.get(end) || [...options.values()][0];
      p.pos = path[path.length - 1];
      await this.say('move', { player: p, path });
    }

    // the 1 moves a wall
    if (face === 1) {
      const w = await agent.chooseWall(this.ctx(p));
      if (w && legalWallEdges(this.board, this.walls, w.wall).includes(w.edge)) {
        this.walls[w.wall] = w.edge;
        await this.say('wall', { player: p, wall: w.wall, edge: w.edge });
      }
    }

    // draw
    const space = this.board.spaces[p.pos];
    const colours = spaceColours(space);
    if (!colours.length) { await this.say('nodraw', { player: p }); return; }
    const card = this.drawCard();
    if (!card) return;
    p.drawn[card] += 1;
    if (card === 'hat') {
      this.discard.push('hat');
      let colour = colours[0];
      if (colours.length > 1) colour = await agent.chooseColour(this.ctx(p, { colours }));
      if (this.bank[colour] > 0) {
        this.bank[colour] -= 1;
        p.hats[colour] += 1;
        await this.say('hat', { player: p, colour });
        if (hasSet(p) && !p.pendingWin) {
          return this.win(p, colourCount(p) === 5 ? 'one hat of each colour' : `five ${COLORS[p.hats.findIndex((h) => h >= 5)].name} hats`);
        }
      } else {
        await this.say('nohat', { player: p, colour });
      }
    } else {
      p.hand.push(card);
      await this.say('draw', { player: p, card });
      if (p.hand.length > RULES.handLimit) {
        const i = await agent.chooseDiscard(this.ctx(p));
        const [gone] = p.hand.splice(i, 1);
        this.discard.push(gone);
        await this.say('discard', { player: p, card: gone });
      }
    }
  }
}
