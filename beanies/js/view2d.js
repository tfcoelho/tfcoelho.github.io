// Beanies: the flat 2D board (SVG). Same interface as the 3D Table in view3d.js.
import { COLORS, spaceColours } from './engine.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent = null) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
};
const R = 0.74;

export class Flat {
  constructor(svg) {
    this.svg = svg;
    this.mode = '2d';
    this.home = 0;
    this.speed = 1;
    this.followers = [];
    this.clickables = [];
    this.onPick = null;
    svg.setAttribute('viewBox', '-14.5 -14.5 29 29');
    const loop = () => { for (const f of this.followers) f(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  setView(mode, home = this.home) { this.home = home; if (this.game) this.build(this.game, this.mySeat); }

  // board coordinates turned so the home side is at the bottom
  xy(p) {
    const a = (-90 + 72 * this.home + 36) * Math.PI / 180;
    const rot = Math.PI / 2 - a;
    return { x: p.x * Math.cos(rot) - p.y * Math.sin(rot), y: p.x * Math.sin(rot) + p.y * Math.cos(rot) };
  }

  build(game, mySeat = null) {
    this.game = game;
    this.board = game.board;
    this.mySeat = mySeat;
    const svg = this.svg;
    svg.innerHTML = '';
    const pts = [0, 1, 2, 3, 4].map((k) => {
      const a = (-90 + 72 * k) * Math.PI / 180;
      return this.xy({ x: 12.6 * Math.cos(a), y: 12.6 * Math.sin(a) });
    });
    el('polygon', { points: pts.map((p) => `${p.x},${p.y}`).join(' '), fill: '#f1e8d8', stroke: '#d9cdb8', 'stroke-width': 0.3, 'stroke-linejoin': 'round' }, svg);
    const paths = el('g', {}, svg);
    for (const e of this.board.edges) {
      const a = this.xy(this.board.spaces[e.a].pos), b = this.xy(this.board.spaces[e.b].pos);
      el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#d6cab5', 'stroke-width': 0.34 }, paths);
    }
    this.spaceEls = [];
    const spaces = el('g', {}, svg);
    for (const s of this.board.spaces) {
      const c = this.xy(s.pos);
      const g = el('g', { transform: `translate(${c.x} ${c.y})` }, spaces);
      const cs = spaceColours(s);
      if (s.kind === 'node') {
        // split along the line to the centre, each half towards its own colour
        const len = Math.hypot(c.x, c.y);
        const ux = c.x / len, uy = c.y / len;
        for (let i = 0; i < 2; i++) {
          const nb = this.board.adj[s.id].map((n) => this.board.spaces[n]).find((n) => n.kind === 'side' && n.biome === cs[i]);
          const q = this.xy(nb.pos);
          const side = Math.sign((q.x - c.x) * -uy + (q.y - c.y) * ux) || 1;
          const sweep = side > 0 ? 1 : 0;
          el('path', { d: `M ${ux * R} ${uy * R} A ${R} ${R} 0 0 ${sweep} ${-ux * R} ${-uy * R} Z`, fill: COLORS[cs[i]].hex }, g);
        }
        el('circle', { r: R, fill: 'none', stroke: '#8d8579', 'stroke-width': 0.06 }, g);
      } else {
        el('circle', { r: s.kind === 'link' ? R * 0.8 : R, fill: s.kind === 'link' ? '#bfb7aa' : COLORS[s.biome].hex }, g);
      }
      const ring = el('circle', { r: R + 0.2, fill: 'none', stroke: '#ffffff', 'stroke-width': 0.22, class: 'pick-ring', visibility: 'hidden' }, g);
      const hit = el('circle', { r: R + 0.1, fill: 'transparent', 'pointer-events': 'none' }, g);
      hit.addEventListener('click', () => this.pick({ kind: 'space', id: s.id }));
      this.spaceEls[s.id] = { g, ring, hit };
    }
    this.bankG = el('g', {}, svg);
    this.edgeEls = this.board.edges.map((e) => {
      const a = this.xy(this.board.spaces[e.a].pos), b = this.xy(this.board.spaces[e.b].pos);
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      const r = el('rect', { x: -0.16, y: -0.65, width: 0.32, height: 1.3, rx: 0.12, fill: '#ffffff', stroke: '#222', 'stroke-width': 0.05, transform: `translate(${m.x} ${m.y}) rotate(${ang})`, visibility: 'hidden', class: 'slot' }, svg);
      r.addEventListener('click', () => this.pick({ kind: 'edge', id: e.id }));
      return r;
    });
    this.wallEls = [0, 1].map((i) => {
      const w = el('rect', { x: -0.17, y: -0.8, width: 0.34, height: 1.6, rx: 0.08, fill: '#3f3c44', visibility: 'hidden' }, svg);
      w.addEventListener('click', () => this.pick({ kind: 'wall', wall: i }));
      return w;
    });
    this.pawnG = el('g', {}, svg);
    this.pawnEls = game.players.map((p) => {
      const g = el('g', {}, this.pawnG);
      const hats = el('g', {}, g);
      el('circle', { r: 0.56, fill: '#fbfbf8', stroke: COLORS[p.home].hex, 'stroke-width': 0.2 }, g);
      const label = p.id === mySeat ? 'You' : p.name.slice(0, 1);
      el('text', { y: 0.2, 'text-anchor': 'middle', 'font-size': label.length > 1 ? 0.42 : 0.6, 'font-weight': 700, fill: COLORS[p.home].hex, 'font-family': 'Inter, sans-serif' }, g).textContent = label;
      return { g, hats, x: 0, y: 0 };
    });
    this.sync(game);
  }

  sync(game) {
    this.layoutPawns(game);
    game.players.forEach((p, i) => this.dressPawn(i, p));
    this.syncWalls(game);
    this.syncBank(game);
  }

  place(id, x, y) {
    const p = this.pawnEls[id];
    p.x = x; p.y = y;
    p.g.setAttribute('transform', `translate(${x} ${y})`);
  }

  layoutPawns(game) {
    const groups = new Map();
    for (const p of game.players) {
      if (!groups.has(p.pos)) groups.set(p.pos, []);
      groups.get(p.pos).push(p.id);
    }
    for (const [pos, ids] of groups) {
      const c = this.xy(this.board.spaces[pos].pos);
      ids.forEach((id, i) => {
        const off = ids.length > 1 ? 0.5 : 0;
        const a = (i / ids.length) * Math.PI * 2 - Math.PI / 2;
        this.place(id, c.x + off * Math.cos(a), c.y + off * Math.sin(a));
      });
    }
  }

  // hats as small dots in a ring around the figure
  dressPawn(i, p) {
    const g = this.pawnEls[i].hats;
    g.innerHTML = '';
    const list = [];
    const order = [p.home, ...[0, 1, 2, 3, 4].filter((c) => c !== p.home)];
    for (const c of order) for (let n = 0; n < p.hats[c]; n++) list.push(c);
    list.forEach((c, k) => {
      const a = -Math.PI / 2 + (k / Math.max(list.length, 6)) * Math.PI * 2;
      el('circle', { cx: 0.88 * Math.cos(a), cy: 0.88 * Math.sin(a), r: 0.24, fill: COLORS[c].hex, stroke: '#fff', 'stroke-width': 0.05 }, g);
    });
  }

  syncWalls(game) {
    game.walls.forEach((edge, i) => {
      const w = this.wallEls[i];
      if (edge == null) { w.setAttribute('visibility', 'hidden'); return; }
      const e = this.board.edges[edge];
      const a = this.xy(this.board.spaces[e.a].pos), b = this.xy(this.board.spaces[e.b].pos);
      const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      w.setAttribute('transform', `translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${ang})`);
      w.setAttribute('visibility', 'visible');
    });
  }

  syncBank(game) {
    const g = this.bankG;
    g.innerHTML = '';
    game.bank.forEach((n, c) => {
      const a = (-90 + 72 * c + 36) * Math.PI / 180;
      const p = this.xy({ x: 2.2 * Math.cos(a), y: 2.2 * Math.sin(a) });
      el('circle', { cx: p.x, cy: p.y, r: 0.6, fill: COLORS[c].hex, stroke: '#fff', 'stroke-width': 0.08 }, g);
      el('text', { x: p.x, y: p.y + 0.22, 'text-anchor': 'middle', 'font-size': 0.62, 'font-weight': 700, fill: '#fff', 'font-family': 'Inter, sans-serif' }, g).textContent = n;
    });
    el('rect', { x: -0.55, y: -0.8, width: 1.1, height: 1.6, rx: 0.15, fill: '#2b2b33' }, g);
    el('text', { x: 0, y: 0.2, 'text-anchor': 'middle', 'font-size': 0.55, 'font-weight': 600, fill: '#fff', 'font-family': 'Inter, sans-serif' }, g).textContent = game.deck.length;
  }

  wait(ms) { return new Promise((r) => setTimeout(r, ms / this.speed)); }

  async movePawn(game, id, path) {
    // walk to the top of the drawing order so the moving figure is on top
    this.pawnG.appendChild(this.pawnEls[id].g);
    for (let i = 1; i < path.length; i++) {
      const from = { x: this.pawnEls[id].x, y: this.pawnEls[id].y };
      const to = this.xy(this.board.spaces[path[i]].pos);
      const dur = 200 / this.speed, t0 = performance.now();
      await new Promise((res) => {
        const step = () => {
          const t = Math.min(1, (performance.now() - t0) / dur);
          this.place(id, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
          t < 1 ? requestAnimationFrame(step) : res();
        };
        step();
      });
    }
    this.layoutPawns(game);
  }

  pick(d) {
    if (!this.onPick) return;
    if (d.kind === 'space' && !this.pickSet.has(`s${d.id}`)) return;
    if (d.kind === 'edge' && !this.pickSet.has(`e${d.id}`)) return;
    if (d.kind === 'wall' && !this.pickSet.has(`w${d.wall}`)) return;
    this.onPick(d);
  }

  setPickable(kind, ids, onPick) {
    this.clearPick();
    this.onPick = onPick;
    this.pickKind = kind;
    this.pickIds = ids;
    this.pickSet = new Set();
    for (const id of ids) {
      if (kind === 'space') {
        const s = this.spaceEls[id];
        s.ring.setAttribute('visibility', 'visible');
        s.hit.setAttribute('pointer-events', 'all');
        s.hit.style.cursor = 'pointer';
        this.pickSet.add(`s${id}`);
        this.clickables.push({ userData: { kind: 'space', id } });
      } else if (kind === 'edge') {
        const r = this.edgeEls[id];
        r.setAttribute('visibility', 'visible');
        r.style.cursor = 'pointer';
        this.pickSet.add(`e${id}`);
        this.clickables.push({ userData: { kind: 'edge', id } });
      } else if (kind === 'wall') {
        const w = this.wallEls[id];
        w.setAttribute('stroke', '#ffffff'); w.setAttribute('stroke-width', 0.12);
        w.style.cursor = 'pointer';
        this.pickSet.add(`w${id}`);
        this.clickables.push({ userData: { kind: 'wall', wall: id } });
      }
    }
  }

  clearPick() {
    for (const s of this.spaceEls || []) { s.ring.setAttribute('visibility', 'hidden'); s.hit.setAttribute('pointer-events', 'none'); s.hit.style.cursor = ''; }
    for (const r of this.edgeEls || []) r.setAttribute('visibility', 'hidden');
    for (const w of this.wallEls || []) { w.removeAttribute('stroke'); w.style.cursor = ''; }
    this.onPick = null;
    this.pickSet = new Set();
    this.clickables = [];
  }

  screenOf(id) {
    const r = this.pawnEls[id].g.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top - 4 };
  }
}
