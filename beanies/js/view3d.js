// Beanies: the 3D table (three.js). Draws the board, pawns, hats, walls and the bank,
// and turns clicks on spaces and wall slots into callbacks.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { COLORS, spaceColours } from './engine.js';

const BOARD_COLOUR = 0xf1e8d8;
const LINK_COLOUR = 0xbfb7aa;
const WALL_COLOUR = 0x4b4850;
const TILE_R = 0.74;

const v3 = (p, y = 0) => new THREE.Vector3(p.x, y, p.y);

export class Table {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x15151a);
    this.persp = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.mode = '3d';
    this.home = 0;
    this.camera = this.persp;
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.enableRotate = false;
    this.controls.enablePan = false;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 60;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3a44, 1.25));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-8, 22, 10);
    sun.castShadow = true;
    this.sun = sun;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16;
    this.scene.add(sun);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clickables = [];
    this.onPick = null;
    this.pulse = [];
    this.followers = [];
    this.speed = 1;

    let down = null;
    canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      this.click(e);
    });
    canvas.addEventListener('pointermove', (e) => this.hover(e));
    window.addEventListener('resize', () => this.resize());
    this.resize();
    const loop = (t) => { this.frame(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.renderer.setSize(r.width, r.height, false);
    this.aspect = r.width / Math.max(1, r.height);
    this.placeCamera();
  }

  // Seen from above, with the player's home side closest (at the bottom of the screen).
  // 3D: a slight tilt from that side. 2D: straight down, no perspective.
  setView(mode, home = this.home) {
    this.mode = mode;
    this.home = home;
    this.placeCamera();
  }

  placeCamera() {
    const a = (-90 + 72 * this.home + 36) * Math.PI / 180;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const aspect = this.aspect || 1;
    const fit = 14.2 / Math.min(1, aspect);
    if (this.sun) this.sun.castShadow = this.mode !== '2d';
    if (this.mode === '2d') {
      this.camera = this.ortho;
      const h = fit;
      this.ortho.left = -h * aspect; this.ortho.right = h * aspect; this.ortho.top = h; this.ortho.bottom = -h;
      this.ortho.position.set(dir.x * 0.01, 40, dir.z * 0.01);
      this.ortho.up.set(-dir.x, 0, -dir.z);
      this.ortho.zoom = 1;
    } else {
      this.camera = this.persp;
      this.persp.aspect = aspect;
      this.persp.fov = 40;
      const tilt = 0.62;
      const d = fit / Math.tan((20 * Math.PI) / 180) * 1.02;
      this.persp.position.set(dir.x * d * Math.sin(tilt), d * Math.cos(tilt), dir.z * d * Math.sin(tilt));
      this.persp.up.set(0, 1, 0);
    }
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.controls.object = this.camera;
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  frame(t) {
    this.controls.update();
    const s = 1 + 0.12 * Math.sin(t / 180);
    for (const m of this.pulse) m.scale.set(s, 1, s);
    // pawns look towards the camera
    const a = (-90 + 72 * this.home + 36) * Math.PI / 180;
    const camAngle = Math.atan2(Math.cos(a), Math.sin(a));
    for (const p of this.pawns || []) {
      p.body.rotation.y = camAngle;
      if (p.marker) p.marker.position.y = (p.marker.userData.base || 2) + 0.12 * Math.sin(t / 300);
    }
    this.renderer.render(this.scene, this.camera);
    for (const f of this.followers) f();
  }

  // ------------------------------------------------------------ building

  build(game, mySeat = null) {
    this.game = game;
    this.mySeat = mySeat;
    this.board = game.board;
    if (this.root) this.scene.remove(this.root);
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // the board slab
    const shape = new THREE.Shape();
    for (let k = 0; k < 5; k++) {
      const a = (-90 + 72 * k) * Math.PI / 180;
      const x = 12.4 * Math.cos(a), y = 12.4 * Math.sin(a);
      k ? shape.lineTo(x, y) : shape.moveTo(x, y);
    }
    const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.2, bevelSegments: 3 });
    slabGeo.rotateX(Math.PI / 2);
    const slab = new THREE.Mesh(slabGeo, new THREE.MeshStandardMaterial({ color: BOARD_COLOUR, roughness: 0.9 }));
    slab.position.y = -0.22; // the bevel would otherwise cover the spaces
    slab.receiveShadow = true;
    this.root.add(slab);
    const table = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: 0x1d1d23, roughness: 1 }));
    table.rotation.x = -Math.PI / 2; table.position.y = -0.82; table.receiveShadow = true;
    this.root.add(table);

    // paths between spaces
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb9, roughness: 1 });
    for (const e of this.board.edges) {
      const a = this.board.spaces[e.a].pos, b = this.board.spaces[e.b].pos;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.32), pathMat);
      m.position.set((a.x + b.x) / 2, 0.02, (a.y + b.y) / 2);
      m.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
      this.root.add(m);
    }

    // spaces
    this.spaceMeshes = [];
    for (const s of this.board.spaces) {
      const g = new THREE.Group();
      g.position.copy(v3(s.pos, 0.05));
      const cs = spaceColours(s);
      if (s.kind === 'node') {
        for (let i = 0; i < 2; i++) {
          // split the crossroads into its two colours, divided along the line to the centre
          const half = new THREE.Mesh(
            new THREE.CylinderGeometry(TILE_R, TILE_R, 0.16, 32, 1, false, 0, Math.PI),
            new THREE.MeshStandardMaterial({ color: COLORS[cs[i]].hex, roughness: 0.6 }));
          // turn the half towards the neighbouring space of its own colour
          const nb = this.board.adj[s.id].map((n) => this.board.spaces[n]).find((n) => n.kind === 'side' && n.biome === cs[i]);
          // split along the line to the board's centre; each half faces its own side
          const rl = Math.hypot(s.pos.x, s.pos.y);
          let px = -s.pos.y / rl, pz = s.pos.x / rl;
          if (px * (nb.pos.x - s.pos.x) + pz * (nb.pos.y - s.pos.y) < 0) { px = -px; pz = -pz; }
          half.rotation.y = Math.atan2(-pz, px);
          half.castShadow = half.receiveShadow = true;
          g.add(half);
        }
        const rim = new THREE.Mesh(new THREE.TorusGeometry(TILE_R, 0.04, 8, 40), new THREE.MeshStandardMaterial({ color: 0x8d8579 }));
        rim.rotation.x = Math.PI / 2; rim.position.y = 0.08;
        g.add(rim);
      } else {
        const tile = new THREE.Mesh(
          new THREE.CylinderGeometry(TILE_R * (s.kind === 'link' ? 0.8 : 1), TILE_R * (s.kind === 'link' ? 0.8 : 1), 0.16, 32),
          new THREE.MeshStandardMaterial({ color: s.kind === 'link' ? LINK_COLOUR : COLORS[s.biome].hex, roughness: 0.6 }));
        tile.castShadow = tile.receiveShadow = true;
        g.add(tile);
      }
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(TILE_R, TILE_R, 0.5, 16), new THREE.MeshBasicMaterial({ visible: false }));
      hit.userData = { kind: 'space', id: s.id };
      g.add(hit);
      const ring = new THREE.Mesh(new THREE.RingGeometry(TILE_R + 0.08, TILE_R + 0.34, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.16; ring.visible = false;
      g.add(ring);
      this.root.add(g);
      this.spaceMeshes[s.id] = { group: g, hit, ring };
    }

    // bank in the middle
    this.bankGroup = new THREE.Group();
    this.root.add(this.bankGroup);
    this.deckMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1, 1.6), new THREE.MeshStandardMaterial({ color: 0x2b2b33, roughness: 0.7 }));
    this.deckMesh.castShadow = true;
    this.root.add(this.deckMesh);

    // walls
    this.wallMeshes = [0, 1].map((i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 0.26), new THREE.MeshStandardMaterial({ color: WALL_COLOUR, roughness: 0.8 }));
      m.castShadow = true;
      m.userData = { kind: 'wall', wall: i };
      this.root.add(m);
      return m;
    });
    this.edgeMarkers = this.board.edges.map((e) => {
      const a = this.board.spaces[e.a].pos, b = this.board.spaces[e.b].pos;
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
      m.position.set((a.x + b.x) / 2, 0.15, (a.y + b.y) / 2);
      m.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
      m.visible = false;
      m.userData = { kind: 'edge', id: e.id };
      this.root.add(m);
      return m;
    });

    // pawns
    this.pawns = game.players.map((p) => this.makePawn(p));
    this.sync(game);
  }

  makeHat(colour) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: COLORS[colour].hex, roughness: 0.95 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.07, 8, 24), mat);
    band.rotation.x = Math.PI / 2;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat);
    pom.position.y = 0.32;
    for (const m of [dome, band, pom]) { m.castShadow = true; g.add(m); }
    return g;
  }

  nameTag(text, colour) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const x = c.getContext('2d');
    x.font = '700 52px Inter, system-ui, sans-serif';
    const w = Math.min(244, x.measureText(text).width + 44);
    x.fillStyle = colour;
    x.beginPath(); x.roundRect((256 - w) / 2, 14, w, 68, 34); x.fill();
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 128, 50);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    s.scale.set(1.7, 0.64, 1);
    s.renderOrder = 10;
    return s;
  }

  makePawn(p) {
    const outer = new THREE.Group();
    const body = new THREE.Group();
    outer.add(body);
    const white = new THREE.MeshStandardMaterial({ color: 0xfbfbf8, roughness: 0.55 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.1, 28), new THREE.MeshStandardMaterial({ color: COLORS[p.home].hex }));
    base.position.y = 0.05;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.42, 6, 16), white);
    torso.position.y = 0.48;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), white);
    head.position.y = 1.05;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
    for (const x of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
      eye.position.set(x, 1.08, 0.27);
      body.add(eye);
    }
    for (const m of [base, torso, head]) { m.castShadow = true; body.add(m); }
    const hats = new THREE.Group();
    hats.position.y = 1.12;
    body.add(hats);
    this.root.add(outer);
    // a name tag in the player's colour, always readable
    const tag = this.nameTag(p.id === this.mySeat ? 'You' : p.name, COLORS[p.home].hex);
    outer.add(tag);
    let marker = null;
    if (p.id === this.mySeat) {
      // a small arrow floating over your own figure
      marker = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x666666 }));
      marker.rotation.x = Math.PI;
      outer.add(marker);
      this.marker = marker;
    }
    return { outer, body, hats, marker, tag, shown: '' };
  }

  // Place everything according to the game state (no animation).
  sync(game) {
    this.layoutPawns(game);
    for (const [i, p] of game.players.entries()) this.dressPawn(i, p);
    this.syncWalls(game);
    this.syncBank(game);
  }

  layoutPawns(game, skip = -1) {
    const groups = new Map();
    for (const p of game.players) {
      if (!groups.has(p.pos)) groups.set(p.pos, []);
      groups.get(p.pos).push(p.id);
    }
    for (const [pos, ids] of groups) {
      const c = this.board.spaces[pos].pos;
      ids.forEach((id, i) => {
        if (id === skip) return;
        const off = ids.length > 1 ? 0.42 : 0;
        const a = (i / ids.length) * Math.PI * 2;
        this.pawns[id].outer.position.set(c.x + off * Math.cos(a), 0.13, c.y + off * Math.sin(a));
      });
    }
  }

  dressPawn(i, p) {
    const key = p.hats.join(',');
    const pawn = this.pawns[i];
    if (pawn.shown === key) return;
    pawn.shown = key;
    pawn.hats.clear();
    let y = 0;
    // home colour first, then the rest
    const order = [p.home, ...[0, 1, 2, 3, 4].filter((c) => c !== p.home)];
    for (const c of order) {
      for (let n = 0; n < p.hats[c]; n++) {
        const h = this.makeHat(c);
        h.position.y = y;
        pawn.hats.add(h);
        y += 0.2;
      }
    }
    if (pawn.marker) pawn.marker.userData.base = 2.25 + y;
    pawn.tag.position.y = 1.55 + y;
  }

  syncWalls(game) {
    game.walls.forEach((edge, i) => {
      const m = this.wallMeshes[i];
      m.visible = edge != null;
      if (edge == null) return;
      const e = this.board.edges[edge];
      const a = this.board.spaces[e.a].pos, b = this.board.spaces[e.b].pos;
      m.position.set((a.x + b.x) / 2, 0.42, (a.y + b.y) / 2);
      m.rotation.set(0, -Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2, 0);
    });
  }

  syncBank(game) {
    this.bankGroup.clear();
    game.bank.forEach((n, c) => {
      const a = (-90 + 72 * c + 36) * Math.PI / 180;
      for (let k = 0; k < n; k++) {
        const h = this.makeHat(c);
        h.scale.setScalar(0.8);
        h.position.set(2.2 * Math.cos(a), 0.12 + k * 0.17, 2.2 * Math.sin(a));
        this.bankGroup.add(h);
      }
    });
    const cards = game.deck.length;
    this.deckMesh.scale.y = Math.max(0.05, cards / 49);
    this.deckMesh.position.set(0, (cards / 49) * 0.5 + 0.02, 0);
  }

  // ------------------------------------------------------------ animation

  wait(ms) { return new Promise((r) => setTimeout(r, ms / this.speed)); }

  async movePawn(game, id, path) {
    const pawn = this.pawns[id].outer;
    for (let i = 1; i < path.length; i++) {
      const from = pawn.position.clone();
      const to = v3(this.board.spaces[path[i]].pos, 0.13);
      const dur = 230 / this.speed;
      const t0 = performance.now();
      await new Promise((res) => {
        const step = () => {
          const t = Math.min(1, (performance.now() - t0) / dur);
          pawn.position.lerpVectors(from, to, t);
          pawn.position.y = 0.13 + Math.sin(Math.PI * t) * 0.6;
          t < 1 ? requestAnimationFrame(step) : res();
        };
        step();
      });
    }
    this.layoutPawns(game);
  }

  // ------------------------------------------------------------ picking

  setPickable(kind, ids, onPick) {
    this.clearPick();
    this.onPick = onPick;
    this.pickKind = kind;
    this.pickIds = ids;
    if (kind === 'space') {
      for (const id of ids) {
        const s = this.spaceMeshes[id];
        s.ring.visible = true;
        this.pulse.push(s.ring);
        this.clickables.push(s.hit);
      }
    } else if (kind === 'edge') {
      for (const id of ids) {
        const m = this.edgeMarkers[id];
        m.visible = true;
        this.clickables.push(m);
      }
    } else if (kind === 'wall') {
      for (const i of ids) {
        this.wallMeshes[i].material.emissive = new THREE.Color(0x555555);
        this.clickables.push(this.wallMeshes[i]);
      }
    }
  }

  clearPick() {
    for (const s of this.spaceMeshes || []) s.ring.visible = false;
    for (const m of this.edgeMarkers || []) m.visible = false;
    for (const m of this.wallMeshes || []) m.material.emissive = new THREE.Color(0x000000);
    this.pulse = [];
    this.clickables = [];
    this.onPick = null;
    this.canvas.style.cursor = '';
  }

  pickAt(e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.clickables, false)[0];
    return hit ? hit.object.userData : null;
  }

  hover(e) {
    if (!this.clickables.length) return;
    this.canvas.style.cursor = this.pickAt(e) ? 'pointer' : '';
  }

  click(e) {
    if (!this.onPick || !this.clickables.length) return;
    const d = this.pickAt(e);
    if (!d) return;
    const cb = this.onPick;
    cb(d);
  }

  // Screen position of a pawn's head, for thought bubbles.
  screenOf(id) {
    const p = this.pawns[id].outer.position.clone();
    p.y += 2.2;
    p.project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
  }
}
