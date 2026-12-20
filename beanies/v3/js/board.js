// Beanies v3: the board, drawn as SVG. Five lands around an upside-down pentagon, the fair.
import { I, RULES, FAIR, sheepIn } from './engine.js';

export const LANDS = [
  { name: 'red', hex: '#dd5244', soft: '#f4bdb2', deep: '#8f2a20' },
  { name: 'blue', hex: '#3f7fd4', soft: '#bcd4f2', deep: '#1f4a86' },
  { name: 'yellow', hex: '#eab52a', soft: '#f8e3a4', deep: '#80600a' },
  { name: 'green', hex: '#41a35a', soft: '#bfe0c0', deep: '#1d5f33' },
  { name: 'purple', hex: '#8d5fc9', soft: '#dac9f0', deep: '#51308a' },
];
// Players have their own colours, so nobody mixes up a player with a land
export const PLAYERS = [
  { hex: '#1f1d24', ink: '#ffffff' }, { hex: '#ffffff', ink: '#1f1d24' }, { hex: '#ff8a1f', ink: '#1f1d24' }, { hex: '#f590c4', ink: '#1f1d24' }, { hex: '#19b3ad', ink: '#1f1d24' },
];

const rad = (d) => d * Math.PI / 180, pol = (r, d) => [r * Math.cos(rad(d)), r * Math.sin(rad(d))];
const R = 13.4, MID = R * Math.cos(rad(36)), IN = 5;
const corner = (k) => pol(R, -90 + 72 * k), mid = (k) => pol(MID, -54 + 72 * k), inner = (k) => pol(IN, -54 + 72 * k);
const pts = (a) => a.map((p) => p.map((x) => x.toFixed(2)).join(',')).join(' ');
const centre = (k) => pol(8.15, -90 + 72 * k);
const text = (x, y, s, size, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" ${extra}>${s}</text>`;

// a beanie: dome, band and pompom, about 1.6 wide
export const beanie = (fill, deep, gold = false) => `<path d="M-.72 .2C-.72-1.02 .72-1.02 .72 .2Z" fill="${fill}"/><path d="M-.3 .1C-.32-.3-.2-.6 0-.72M.3 .1C.32-.3 .2-.6 0-.72" stroke="${deep}" stroke-width=".07" fill="none" opacity=".55"/><rect x="-.84" y=".06" width="1.68" height=".42" rx=".2" fill="${gold ? '#fff3c4' : fill}" stroke="${deep}" stroke-width=".08"/><circle cy="-.84" r=".25" fill="${gold ? '#fff3c4' : fill}" stroke="${deep}" stroke-width=".07"/>`;
export const ball = (c, r = 0.42) => `<circle r="${r}" fill="${LANDS[c].hex}"/><path d="M${-r * 0.8} ${-r * 0.2}Q0 ${-r * 0.9} ${r * 0.8} ${r * 0.1}M${-r * 0.7} ${r * 0.45}Q${r * 0.1} ${-r * 0.3} ${r * 0.75} ${r * 0.5}" stroke="${LANDS[c].deep}" stroke-width="${r * 0.16}" fill="none" opacity=".6"/>`;

// the thicker the wool, the fluffier the sheep
function sheep(p, d, letter) {
  const f = 0.34 + d * 0.085, wool = d ? '#fffdf6' : '#ecd9c6', o = [[-0.42, 0], [0.4, 0], [0, -0.22], [-0.2, 0.18], [0.22, 0.18]];
  return `<ellipse cy=".62" rx=".72" ry=".14" fill="#000" opacity=".13"/><path d="M-.32 .3v.36M.3 .3v.36" stroke="#3b3036" stroke-width=".13" stroke-linecap="round"/>
    ${o.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${f}" fill="${wool}"/>`).join('')}<ellipse cx="-.82" cy="-.14" rx=".22" ry=".27" fill="#3b3036"/><circle cx="-.88" cy="-.2" r=".045" fill="#fff"/>
    <rect x="-.4" y="-.4" width=".84" height=".76" rx=".2" fill="${PLAYERS[p].hex}" stroke="#1f1d24" stroke-width=".05"/>${text(0.02, 0.2, letter, 0.58, PLAYERS[p].ink, 'font-weight="800"')}`;
}
function figure(p, letter) {
  const c = PLAYERS[p];
  return `<ellipse cy=".98" rx=".7" ry=".2" fill="#000" opacity=".2"/><path d="M-.56 .95C-.6 .1-.35-.1 0-.1S.6 .1 .56 .95Z" fill="${c.hex}" stroke="#1f1d24" stroke-width=".06"/><circle cy="-.42" r=".46" fill="#fffdf7" stroke="#1f1d24" stroke-width=".06"/><circle cx="-.15" cy="-.4" r=".055" fill="#1f1d24"/><circle cx=".15" cy="-.4" r=".055" fill="#1f1d24"/>
    <g transform="translate(0 -.86) scale(.62)">${beanie(c.hex, '#1f1d24')}</g>${text(0, 0.68, letter, 0.62, c.ink, 'font-weight="800"')}`;
}
const SHIELD = '<path d="M0-.5L.45-.32V.05C.45 .36 .2 .52 0 .6C-.2 .52-.45 .36-.45 .05V-.32Z"/>';
const PAW = '<ellipse cy=".2" rx=".3" ry=".25"/><circle cx="-.36" cy="-.08" r=".13"/><circle cx="-.13" cy="-.3" r=".14"/><circle cx=".15" cy="-.3" r=".14"/><circle cx=".37" cy="-.08" r=".13"/>';
export const ICON = { shield: SHIELD, paw: PAW };

export class Board {
  constructor(svg) { this.svg = svg; svg.setAttribute('viewBox', '-14.2 -14.6 28.4 26.4'); this.onPick = null; }

  draw(s, names, { pick = null, notes = {}, glow = -1 } = {}) {
    const n = s[I.n], at = (spot) => { for (let p = 0; p < n; p++) if (s[I.pawn + p] === spot) return p; return -1; };
    const can = (kind, id) => pick && pick.kind === kind && pick.ids.includes(id);
    let h = `<polygon points="${pts([0, 1, 2, 3, 4].map((k) => pol(R + 0.55, -90 + 72 * k)))}" fill="#fbf4e4" stroke="#fbf4e4" stroke-width=".9" stroke-linejoin="round"/>`;
    for (let k = 0; k < 5; k++) {
      const L = LANDS[k], [x, y] = centre(k), d = s[I.thick + k], live = can('land', k);
      h += `<g class="land ${live ? 'pick' : ''} ${pick && pick.kind === 'land' && !live ? 'dim' : ''} ${glow === k ? 'glow' : ''}" ${live ? `data-land="${k}" tabindex="0" role="button" aria-label="${L.name} land"` : ''}>
        <polygon points="${pts([corner(k), mid(k), inner(k), inner((k + 4) % 5), mid((k + 4) % 5)])}" fill="${L.soft}" stroke="#fbf4e4" stroke-width=".35" stroke-linejoin="round"/>`;
      // wool track: how many wool each sheep gives now
      h += `<g transform="translate(${x} ${y - 2.75})"><rect x="-1.75" y="-.62" width="3.5" height="1.24" rx=".62" fill="#fffdf7" opacity=".85"/>${[0, 1, 2].map((i) => `<g transform="translate(${(i - 1) * 1.06} 0)">${i < d ? ball(k, 0.45) : `<circle r=".4" fill="none" stroke="${L.deep}" stroke-width=".06" stroke-dasharray=".16 .14" opacity=".6"/>`}</g>`).join('')}</g>`;
      // six plots for sheep
      const flock = []; for (let p = 0; p < n; p++) for (let i = 0; i < s[I.sheep + p * 5 + k]; i++) flock.push(p);
      for (let i = 0; i < RULES.plots; i++) {
        const px = x + ((i % 3) - 1) * 2.1, py = y - 1 + Math.floor(i / 3) * 1.75;
        h += `<g transform="translate(${px} ${py})">${i < flock.length ? sheep(flock[i], d, names[flock[i]][0]) : `<ellipse cy=".5" rx=".62" ry=".17" fill="${L.deep}" opacity=".16"/>`}</g>`;
      }
      h += '</g>';
      for (const [j, icon, dx] of [[0, SHIELD, -1.45], [5, PAW, 1.45]]) {
        const spot = j + k, who = at(spot), on = can('spot', spot), cy = y + 2.85;
        h += `<g class="spot ${on ? 'pick' : ''}" ${on ? `data-spot="${spot}" tabindex="0" role="button" aria-label="${j ? 'raid' : 'guard'} the ${L.name} land"` : ''} transform="translate(${x + dx} ${cy})"><title>${j ? 'Raid' : 'Guard'} the ${L.name} land</title>
          <circle r=".98" fill="${j ? L.deep : '#fffdf7'}" stroke="${L.deep}" stroke-width=".12" class="ring"/><g fill="${j ? '#fffdf7' : L.deep}" transform="scale(1.05)" ${who >= 0 ? 'opacity=".25"' : ''}>${icon}</g>${who >= 0 ? `<g transform="translate(0 .05) scale(.95)">${figure(who, names[who][0])}</g>` : ''}</g>`;
      }
    }
    // the fair, with the bank of hats
    const on = can('spot', FAIR), visitors = []; for (let p = 0; p < n; p++) if (s[I.pawn + p] === FAIR) visitors.push(p);
    h += `<g class="spot ${on ? 'pick' : ''}" ${on ? `data-spot="${FAIR}" tabindex="0" role="button" aria-label="the fair"` : ''}><polygon class="ring" points="${pts([0, 1, 2, 3, 4].map((k) => pol(IN - 0.3, -54 + 72 * k)))}" fill="#fffdf7" stroke="#e8c15a" stroke-width=".22" stroke-linejoin="round"/>
      ${text(0, -1.95, 'The fair', 0.95, '#1f1d24', 'font-weight="700" class="disp"')}${LANDS.map((L, c) => `<g transform="translate(${(c - 2) * 1.42} -.55) scale(.66)">${beanie(L.hex, L.deep)}</g>${text((c - 2) * 1.42, 0.55, s[I.bank + c], 0.72, '#1f1d24', 'font-weight="700"')}`).join('')}
      ${visitors.length ? visitors.map((p, i) => `<g transform="translate(${(i - (visitors.length - 1) / 2) * 1.35} 2.1) scale(.95)">${figure(p, names[p][0])}</g>`).join('') : text(0, 1.9, 'swap 1 for 1', 0.72, '#6d6570')}</g>`;
    for (const k in notes) { // last, so nothing covers them
      const [x, y] = centre(+k), w = notes[k].length * 0.4 + 1.1;
      h += `<g class="note" transform="translate(${x} ${y + (k == 2 || k == 3 ? 4.15 : -4.05)})"><rect x="${-w / 2}" y="-.68" width="${w}" height="1.32" rx=".66" fill="#1f1d24"/>${text(0, 0.27, notes[k], 0.82, '#fffdf7', 'font-weight="700"')}</g>`;
    }
    this.svg.innerHTML = h;
    for (const e of this.svg.querySelectorAll('.pick')) {
      const go = () => this.onPick && this.onPick(+(e.dataset.land ?? e.dataset.spot));
      e.onclick = go; e.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } };
    }
  }

  screenOf(k) { // where a land (0-4) or the fair (5) is on the screen
    const [x, y] = k < 5 ? centre(k) : [0, 0], m = this.svg.getScreenCTM(); return { x: m.a * x + m.e, y: m.d * (y - 1) + m.f };
  }
}
export { sheepIn };
