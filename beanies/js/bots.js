// Beanies: scripted bots that think out loud. Simple heuristics, not an AI.
import {
  COLORS, RULES, routes, fallbackRoutes, distances, legalWallEdges, spaceColours,
  describeSpace, hasSet, hatTotal, colourCount, remaining, CARD_INFO,
} from './engine.js';

const HAT_P = RULES.deck.hat / Object.values(RULES.deck).reduce((a, b) => a + b, 0);
const ACTION_VALUE = 0.12;
const CARD_KEEP = { adamastor: 5, shield: 4, fairWind: 3, crossWall: 2, dropAnchor: 2.2 };
const cname = (c) => COLORS[c].name;
const list = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

// What a player is going for, and how much each colour is worth to them right now.
export function plan(p, game) {
  const bank = game.bank;
  const missing = [0, 1, 2, 3, 4].filter((c) => p.hats[c] === 0);
  const eachOk = missing.every((c) => bank[c] > 0);
  let five = 0;
  for (let c = 0; c < 5; c++) if (p.hats[c] > p.hats[five] || (p.hats[c] === p.hats[five] && c === p.home)) five = c;
  const fiveLeft = 5 - p.hats[five];
  const fiveOk = bank[five] >= fiveLeft;
  const eachLeft = missing.length;
  let mode;
  if (eachOk && (!fiveOk || eachLeft <= fiveLeft)) mode = 'each';
  else if (fiveOk) mode = 'five';
  else mode = 'points';
  const w = [0, 1, 2, 3, 4].map((c) => {
    if (bank[c] === 0) return 0;
    if (mode === 'each') return missing.includes(c) ? 1 : 0.35;
    if (mode === 'five') return c === five ? 1 : 0.35;
    return 0.6;
  });
  const wanted = mode === 'each' ? missing : mode === 'five' ? [five] : [0, 1, 2, 3, 4].filter((c) => bank[c] > 0);
  return { mode, w, wanted, five, left: mode === 'each' ? eachLeft : mode === 'five' ? fiveLeft : null };
}

function planText(pl) {
  if (pl.mode === 'each') return `going for one of each; I still need ${list(pl.wanted.map(cname))}`;
  if (pl.mode === 'five') return `going for five ${cname(pl.five)}; ${pl.left} to go`;
  return 'no set is possible any more, so every hat is a point';
}

function landValue(board, id, w) {
  const cs = spaceColours(board.spaces[id]);
  if (!cs.length) return 0;
  return HAT_P * Math.max(...cs.map((c) => w[c])) + (1 - HAT_P) * ACTION_VALUE;
}

// Value of standing on `id`: what I draw here now, plus the best I can expect from next turn's roll.
function spotValue(board, walls, id, w, withDraw = true) {
  let future = 0;
  for (let r = 1; r <= 6; r++) {
    let best = 0;
    for (const [end] of routes(board, walls, id, r)) best = Math.max(best, landValue(board, end, w));
    future += best / 6;
  }
  return (withDraw ? landValue(board, id, w) : 0) + 0.8 * future;
}

// Distance from a player to the nearest space giving a colour they want.
function nearWanted(board, walls, pos, wanted) {
  const d = distances(board, walls, pos);
  let best = 30;
  for (const s of board.spaces) {
    if (spaceColours(s).some((c) => wanted.includes(c))) best = Math.min(best, d[s.id]);
  }
  return best;
}

export class BotAgent {
  constructor(game) { this.game = game; this.plan = null; }

  async think(p, text) { await this.game.say('think', { player: p, text }); }

  leader(p) {
    const others = this.game.players.filter((o) => o.id !== p.id);
    return others.sort((a, b) => remaining(a) - remaining(b) || hatTotal(b) - hatTotal(a))[0];
  }

  async chooseCard({ me: p, face }) {
    const g = this.game, board = g.board;
    const pl = plan(p, g);
    const notes = [`Rolled ${face}${face === 1 ? ' (the wall face)' : ''}. I'm ${planText(pl)}.`];

    // movement options, with and without a card
    const options = [];
    const add = (cardIdx, label, steps, cross, cost, delta) => {
      let r = routes(board, g.walls, p.pos, steps, cross);
      if (!r.size) r = fallbackRoutes(board, g.walls, p.pos, steps);
      for (const [end] of r) {
        options.push({ cardIdx, label, end, steps, delta, value: spotValue(board, g.walls, end, pl.w) - cost });
      }
    };
    add(null, null, face, 0, 0);
    const idx = (t) => p.hand.indexOf(t);
    if (idx('fairWind') >= 0) {
      add(idx('fairWind'), 'fairWind', face + 1, 0, 0.1, 1);
      if (face > 1) add(idx('fairWind'), 'fairWind', face - 1, 0, 0.1, -1);
    }
    if (idx('crossWall') >= 0 && g.walls.some((x) => x != null)) add(idx('crossWall'), 'crossWall', face, 1, 0.12);
    if (idx('dropAnchor') >= 0 && spaceColours(board.spaces[p.pos]).length) {
      options.push({ cardIdx: idx('dropAnchor'), label: 'dropAnchor', end: p.pos, value: spotValue(board, g.walls, p.pos, pl.w) - 0.1 });
    }
    options.sort((a, b) => b.value - a.value);
    const best = options[0];
    const plain = options.filter((o) => o.cardIdx == null).sort((a, b) => b.value - a.value)[0];

    // the Adamastor
    const steal = idx('adamastor') >= 0 ? this.bestSteal(p, pl) : null;
    if (steal && steal.score >= 2) {
      this.plan = plain;
      notes.push(steal.why);
      await this.think(p, notes.join(' '));
      return { index: idx('adamastor'), target: steal.target, colour: steal.colour };
    }

    this.plan = best;
    const dest = describeSpace(board, best.end);
    const cs = spaceColours(board.spaces[best.end]);
    const good = cs.filter((c) => pl.w[c] === 1);
    let why;
    if (best.label === 'dropAnchor') why = `I'll drop anchor and draw here again: this spot is better than anywhere ${face} away.`;
    else if (!cs.length) why = `Heading to ${dest}: no card there, but it puts me closer to what I need.`;
    else if (good.length) why = `Heading to ${dest}: a hat card there would be ${good.length > 1 ? 'a colour' : cname(good[0])} I need.`;
    else why = `Heading to ${dest}: nothing I need is in reach, but any hat is a point and I might draw a card.`;
    if (best.label === 'fairWind') why = `Fair wind, ${best.delta > 0 ? '+1' : '-1'}: that makes it ${best.steps}. ` + why;
    if (best.label === 'crossWall') why = `Crossing a wall this move. ` + why;
    notes.push(why);
    await this.think(p, notes.join(' '));
    return best.cardIdx == null ? null : { index: best.cardIdx, delta: best.delta };
  }

  bestSteal(p, pl) {
    const g = this.game;
    let best = null;
    for (const t of g.players) {
      if (t.id === p.id || hatTotal(t) < 2) continue;
      for (let c = 0; c < 5; c++) {
        if (!t.hats[c]) continue;
        const me = { ...p, hats: p.hats.slice() }; me.hats[c] += 1;
        const them = { ...t, hats: t.hats.slice() }; them.hats[c] -= 1;
        let score = 0, why = '';
        if (hasSet(me)) {
          score = 10;
          why = `Adamastor on ${t.name}: their ${cname(c)} hat completes my set. Beanies! If I still hold it at the start of my next turn, I win.`;
        } else if (remaining(t) <= 1 && remaining(them) > remaining(t)) {
          score = 6;
          why = `Adamastor on ${t.name}: they are one hat from winning, so I take their ${cname(c)} hat.`;
        } else if (g.round >= RULES.rounds - 1) {
          score = 2 + pl.w[c] + (hatTotal(t) >= Math.max(...g.players.map(hatTotal)) ? 1 : 0);
          why = `Adamastor on ${t.name}: the game is nearly over, and their ${cname(c)} hat is a point for me and one less for them.`;
        }
        if (score && (!best || score > best.score)) best = { score, target: t.id, colour: c, why };
      }
    }
    return best;
  }

  async chooseMove({ options }) {
    if (this.plan && options.has(this.plan.end)) return this.plan.end;
    return [...options.keys()][0];
  }

  async chooseWall({ me: p }) {
    const g = this.game, board = g.board;
    const lead = this.leader(p);
    const lp = plan(lead, g), mp = plan(p, g);
    const before = nearWanted(board, g.walls, lead.pos, lp.wanted);
    const mineBefore = nearWanted(board, g.walls, p.pos, mp.wanted);
    let best = null;
    const slots = g.walls[0] == null ? [0] : g.walls[1] == null ? [1] : [0, 1];
    for (const wi of slots) {
      for (const e of legalWallEdges(board, g.walls, wi)) {
        const walls = g.walls.slice(); walls[wi] = e;
        const harm = nearWanted(board, walls, lead.pos, lp.wanted) - before;
        const cost = nearWanted(board, walls, p.pos, mp.wanted) - mineBefore;
        const score = harm - 0.8 * cost + Math.random() * 0.01;
        if (!best || score > best.score) best = { wall: wi, edge: e, score, harm };
      }
    }
    const ed = board.edges[best.edge];
    const where = `between ${describeSpace(board, ed.a)} and ${describeSpace(board, ed.b)}`;
    const text = best.harm > 0
      ? `The 1 moves a wall: I put it ${where} to slow ${lead.name}, who ${lp.mode === 'each' ? `needs ${list(lp.wanted.map(cname))}` : lp.mode === 'five' ? `is collecting ${cname(lp.five)}` : 'is ahead on points'}.`
      : `The 1 moves a wall. I can't really hurt ${lead.name} with it, so I put it ${where}, out of my own way.`;
    await this.think(p, text);
    return { wall: best.wall, edge: best.edge };
  }

  async chooseColour({ me: p, colours }) {
    const pl = plan(p, this.game);
    const c = colours.slice().sort((a, b) => pl.w[b] - pl.w[a] || this.game.bank[b] - this.game.bank[a])[0];
    await this.think(p, `A hat card on a crossroads: I take ${cname(c)}${pl.w[c] === 1 ? ', which I need' : ''}.`);
    return c;
  }

  async chooseDiscard({ me: p }) {
    let worst = 0;
    p.hand.forEach((c, i) => { if (CARD_KEEP[c] < CARD_KEEP[p.hand[worst]]) worst = i; });
    await this.think(p, `Four cards, the limit is 3: I throw away ${CARD_INFO[p.hand[worst]].name}.`);
    return worst;
  }

  async useShield({ me: p, attacker }) {
    await this.think(p, `Shield! ${attacker.name} doesn't get my hat.`);
    return true;
  }
}

export { colourCount };
