// Beanies v2: the 3D and 2D boards of v1, adapted: smaller spaces (the outer ring has more of them),
// one wall per player in that player's colour, no card deck, and a glow when a biome blooms.
import * as THREE from 'three';
import { Table } from '../../js/view3d.js';
import { Flat } from '../../js/view2d.js';
import { COLORS, spaceColours } from './engine.js';

const TILE = 0.82;
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, angle: Math.atan2(b.y - a.y, b.x - a.x) });
const ofBiome = (board, c) => board.spaces.filter((s) => spaceColours(s).includes(c));

export class Table2 extends Table {
  build(game, mySeat = null) {
    super.build(game, mySeat);
    for (const s of this.spaceMeshes) s.group.scale.set(TILE, 1, TILE);
    this.deckMesh.visible = false;
  }

  syncWalls(game) {
    while (this.wallMeshes.length < 5) {
      const m = this.wallMeshes[0].clone();
      this.wallMeshes.push(m); this.root.add(m);
    }
    game.walls.forEach((edge, i) => {
      const m = this.wallMeshes[i];
      m.visible = edge != null;
      if (edge == null) return;
      if (!m.userData.own) { m.material = new THREE.MeshStandardMaterial({ color: COLORS[i].hex, roughness: 0.7 }); m.userData = { kind: 'wall', wall: i, own: true }; }
      const e = this.board.edges[edge], at = middle(this.board.spaces[e.a].pos, this.board.spaces[e.b].pos);
      m.position.set(at.x, 0.42, at.y);
      m.rotation.set(0, -at.angle + Math.PI / 2, 0);
    });
  }

  glow(colour, ms) {
    const mat = new THREE.MeshBasicMaterial({ color: COLORS[colour].hex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    const geo = new THREE.RingGeometry(0.66, 1.05, 32), g = new THREE.Group();
    for (const s of ofBiome(this.board, colour)) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2; m.position.set(s.pos.x, 0.2, s.pos.y);
      g.add(m);
    }
    const root = this.root;
    root.add(g);
    setTimeout(() => { root.remove(g); geo.dispose(); mat.dispose(); }, ms);
  }
}

export class Flat2 extends Flat {
  build(game, mySeat = null) {
    super.build(game, mySeat);
    for (const s of this.spaceEls) s.g.setAttribute('transform', `${s.g.getAttribute('transform')} scale(${TILE})`);
  }

  syncWalls(game) {
    while (this.wallEls.length < 5) {
      const w = this.wallEls[0].cloneNode(true);
      this.svg.insertBefore(w, this.pawnG); this.wallEls.push(w);
    }
    this.wallEls.forEach((w, i) => { w.setAttribute('fill', COLORS[i].hex); w.setAttribute('stroke', '#2b2b33'); w.setAttribute('stroke-width', 0.1); });
    super.syncWalls(game);
  }

  syncBank(game) {
    super.syncBank(game);
    this.bankG.lastChild.remove(); this.bankG.lastChild.remove(); // the deck and its number
  }

  clearPick() { super.clearPick(); if (this.game) this.syncWalls(this.game); }

  glow(colour, ms) {
    const g = svgEl('g', { class: 'glow' });
    for (const s of ofBiome(this.board, colour)) {
      const c = this.xy(s.pos);
      g.appendChild(svgEl('circle', { cx: c.x, cy: c.y, r: 0.8, fill: 'none', stroke: COLORS[colour].hex, 'stroke-width': 0.3 }));
    }
    this.svg.insertBefore(g, this.pawnG);
    setTimeout(() => g.remove(), ms);
  }
}
