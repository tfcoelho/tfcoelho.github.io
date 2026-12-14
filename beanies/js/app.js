// Beanies: the page. Connects the rules engine, the bots, the board and the panel.
// Multiplayer: both browsers run the same game from the same seed (lockstep) and
// only send each other their decisions and "next turn" clicks, over PeerJS.
import {
  Game, COLORS, RULES, CARD_INFO, routes, legalWallEdges, describeSpace, spaceColours,
  hatTotal, colourCount, seeded,
} from './engine.js';
import { BotAgent, plan } from './bots.js';
import { Table } from './view3d.js';
import { Flat } from './view2d.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const swatch = (c) => `<span class="sw" style="background:${COLORS[c].hex}"></span>`;
const hatIcon = (c) => `<span class="hat" style="background:${COLORS[c].hex}" title="${COLORS[c].name}"></span>`;
const dotsHtml = (text) => esc(text).replace(/\[c(\d)\]/g, (_, c) => swatch(+c));

// Two boards: 3D (three.js) and flat 2D (SVG). `table` is whichever is showing.
let table3d = null;
try { table3d = new Table($('#stage')); } catch (e) { console.warn('No WebGL', e); }
const flat = new Flat($('#flat'));
let table = table3d || flat;
if (!table3d) { $('#stage').hidden = true; $('#flat').removeAttribute('hidden'); }

let speed = 1;
let auto = false;
let game = null;
let session = 0; // bumps on every new game, so old async turns stop talking
let mySeat = null; // the seat this browser plays, or null when watching
let net = null; // multiplayer connection, if any
let sync = null; // lockstep decision channel

function spaceHtml(id) {
  const s = game.board.spaces[id];
  if (s.kind === 'side') return `a ${swatch(s.biome)} space`;
  if (s.kind === 'node') return `the ${swatch(s.biomes[0])}${swatch(s.biomes[1])} crossroads`;
  return 'a grey link space';
}
const nameOf = (p) => (p.id === mySeat ? 'You' : p.name);
const who = (p) => `<span class="who" style="color:${COLORS[p.home].hex}">${esc(nameOf(p))}</span>`;

// ------------------------------------------------------------------ lockstep sync

// Every decision a human makes, and every "next turn" click, is a numbered sync point.
// Both browsers reach the same points in the same order. The browser that owns a point
// produces the value and sends it; the other waits for it. Points anyone may answer
// (the "next turn" button) take whichever answer comes first.
class Sync {
  constructor(send) { this.send = send; this.n = 0; this.got = new Map(); this.waiters = new Map(); }
  receive(i, v) {
    if (this.waiters.has(i)) this.waiters.get(i)(v); else this.got.set(i, v);
  }
  point(produce) {
    const i = this.n++;
    if (this.got.has(i)) { const v = this.got.get(i); this.got.delete(i); return Promise.resolve(v); }
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; this.waiters.delete(i); resolve(v); } };
      this.waiters.set(i, finish);
      if (produce) produce().then((v) => { if (!done) { this.send({ t: 'd', i, v }); finish(v); } });
    });
  }
}

// ------------------------------------------------------------------ panel

function renderPlayers() {
  if (!game) return;
  $('#players').innerHTML = game.players.map((p) => {
    const hats = [];
    p.hats.forEach((n, c) => { for (let i = 0; i < n; i++) hats.push(hatIcon(c)); });
    const tag = p.isBot ? 'bot' : p.id === mySeat ? 'you' : 'friend';
    const pend = p.pendingWin ? ' · <b style="color:var(--accent)">Beanies!</b>' : '';
    const t = hatTotal(p), k = colourCount(p);
    return `<div class="player ${p.id === game.current && !game.winner ? 'now' : ''}">
      <span class="dot" style="background:${COLORS[p.home].hex}"></span>
      <span class="name">${esc(nameOf(p))}<small>${tag}</small></span>
      <span class="hats">${hats.join('')}</span>
      <span class="meta">${t} hat${t === 1 ? '' : 's'} · ${k} colour${k === 1 ? '' : 's'} · ${p.hand.length} card${p.hand.length === 1 ? '' : 's'} in hand${pend}</span>
    </div>`;
  }).join('');
  $('#round').textContent = `Round ${game.round} of ${RULES.rounds}`;
  $('#deckinfo').textContent = `${game.deck.length} cards in the deck`;
}

function renderHand(live = null) {
  const me = game && mySeat != null ? game.players[mySeat] : null;
  $('#hand-wrap').hidden = !me;
  if (!me) return;
  if (!me.hand.length) { $('#hand').innerHTML = '<span class="empty">No cards yet. Land on a coloured space to draw.</span>'; return; }
  $('#hand').innerHTML = '';
  me.hand.forEach((type, i) => {
    const b = document.createElement('button');
    b.className = 'cardv';
    b.innerHTML = `<b>${CARD_INFO[type].name}</b>${CARD_INFO[type].text}`;
    const ok = live && live.can(type, i);
    b.disabled = !ok;
    if (ok) { b.classList.add('live'); b.onclick = () => live.pick(type, i); }
    $('#hand').appendChild(b);
  });
}

function renderStats() {
  const p = mySeat != null ? game.players[mySeat] : game.players[game.current];
  $('#stats-wrap h3').textContent = mySeat != null ? 'Cards you drew this game' : `Cards ${p.name} drew`;
  const rows = Object.keys(CARD_INFO).map((t) => `<span>${CARD_INFO[t].name}</span><b>${p.drawn[t]}</b>`);
  const total = Object.values(p.drawn).reduce((a, b) => a + b, 0);
  $('#stats').innerHTML = rows.join('') + `<span>Total draws</span><b>${total}</b>`;
}

function refresh() { renderPlayers(); renderStats(); }

function log(html, cls = '') {
  const li = document.createElement('li');
  li.className = cls;
  li.innerHTML = html;
  $('#log').appendChild(li);
  $('#log').scrollTop = $('#log').scrollHeight;
}

function setPrompt(text, buttons = []) {
  $('#prompt').innerHTML = text;
  const box = $('#choices');
  box.innerHTML = '';
  for (const b of buttons) {
    const el = document.createElement('button');
    el.innerHTML = b.label;
    if (b.ghost) el.className = 'ghost';
    el.onclick = b.onClick;
    box.appendChild(el);
  }
}

function showDie(face, rollable = false) {
  const d = $('#die');
  d.classList.add('show');
  d.classList.toggle('rollable', rollable);
  if (rollable) { d.innerHTML = '<span>Roll</span>'; return; }
  d.innerHTML = face === 1 ? '1<small>wall</small>' : String(face);
  d.classList.remove('rolling'); void d.offsetWidth; d.classList.add('rolling');
}

// thought bubble that follows a pawn and stays until the next turn
let bubbleFor = null;
let bubbleLines = [];
const followBubble = (board) => () => {
  if (bubbleFor == null || board !== table) return;
  const s = table.screenOf(bubbleFor);
  const b = $('#bubble');
  b.style.left = `${s.x}px`;
  b.style.top = `${s.y}px`;
};
for (const t of [table3d, flat]) if (t) t.followers.push(followBubble(t));
function planLine(p) {
  const pl = plan(p, game);
  if (pl.mode === 'each') return `One of each · needs ${pl.wanted.map(swatch).join('')}`;
  if (pl.mode === 'five') return `Five of ${swatch(pl.five)} · ${pl.left} to go`;
  return 'No set possible · collecting points';
}
function bubble(p, text) {
  if (bubbleFor !== p.id) bubbleLines = [];
  bubbleFor = p.id;
  bubbleLines.push(`<li>${dotsHtml(text)}</li>`);
  $('#bubble').innerHTML = `<b style="color:${COLORS[p.home].hex}">${esc(nameOf(p))}</b><div class="plan">${planLine(p)}</div><ul>${bubbleLines.join('')}</ul>`;
  $('#bubble').hidden = false;
}
function hideBubble() { bubbleFor = null; bubbleLines = []; $('#bubble').hidden = true; }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms / speed));

// "Let X play": the player decides when each bot turn starts.
function gate(p) {
  const produce = () => new Promise((resolve) => {
    if (auto) { setTimeout(() => resolve('go'), 500 / speed); return; }
    setPrompt(`Next: ${who(p)}.`, [{ label: `Let ${esc(nameOf(p))} play ▶`, onClick: () => resolve('go') }]);
  });
  if (sync) return sync.point(produce);
  return produce();
}

// ------------------------------------------------------------------ the view: narrates game events

class PageView {
  constructor(id) { this.id = id; }
  live() { return this.id === session; }
  async event(type, d) {
    if (!this.live()) return;
    const p = d.player;
    switch (type) {
      case 'start':
        table.build(game, mySeat);
        table.setView(table === flat ? '2d' : '3d', mySeat != null ? game.players[mySeat].home : 0);
        refresh(); renderHand();
        log(`${who(game.players[game.first])} goes first.`, 'sys');
        break;
      case 'round':
        log(`Round ${d.round}`, 'round');
        refresh();
        break;
      case 'turn':
        refresh();
        if (p.isBot) {
          await gate(p);
          hideBubble();
          setPrompt(`${who(p)} is playing.`);
        } else {
          hideBubble();
        }
        break;
      case 'roll':
        showDie(d.face);
        log(`${who(p)} rolls ${d.face}${d.face === 1 ? ' (wall)' : ''}.`, 'sys');
        await sleep(p.isBot ? 600 : 250);
        break;
      case 'think':
        bubble(p, d.text);
        log(`${who(p)}: ${dotsHtml(d.text)}`, 'think');
        await sleep(Math.min(2600, 900 + d.text.length * 18));
        break;
      case 'play': {
        const extra = d.card === 'fairWind' ? ` (${d.choice.delta > 0 ? '+1' : '−1'})` : d.card === 'adamastor' ? ` on ${who(game.players[d.choice.target])}` : '';
        log(`${who(p)} plays <b>${CARD_INFO[d.card].name}</b>${extra}.`);
        refresh(); renderHand();
        await sleep(450);
        break;
      }
      case 'shield':
        log(`${who(p)} blocks it with a <b>Shield</b>.`);
        refresh(); renderHand();
        await sleep(600);
        break;
      case 'steal':
        log(`${who(p)} takes ${who(d.target)}'s ${swatch(d.colour)} hat.`);
        table.sync(game); refresh();
        await sleep(700);
        break;
      case 'beanies':
        log(d.confirmed ? `${who(p)} still holds the set. <b>Beanies!</b>` : `${who(p)} shouts <b>"Beanies!"</b> The set counts at the start of their next turn, if they still hold it.`);
        refresh();
        await sleep(800);
        break;
      case 'move':
        table.clearPick();
        await table.movePawn(game, p.id, d.path);
        log(`${who(p)} moves to ${spaceHtml(p.pos)}.`, 'sys');
        break;
      case 'wall':
        table.syncWalls(game);
        log(`${who(p)} moves a wall.`, 'sys');
        await sleep(400);
        break;
      case 'nodraw':
        log(`${who(p)} is on a grey link space: no card.`, 'sys');
        break;
      case 'hat':
        table.sync(game); refresh();
        log(`${who(p)} draws a hat card: ${swatch(d.colour)} hat.`);
        await sleep(600);
        break;
      case 'nohat':
        log(`${who(p)} draws a hat card, but no ${swatch(d.colour)} hats are left.`);
        await sleep(400);
        break;
      case 'draw':
        log(p.id === mySeat ? `You draw <b>${CARD_INFO[d.card].name}</b>.` : `${who(p)} draws a card and keeps it hidden.`, 'sys');
        refresh(); renderHand();
        await sleep(250);
        break;
      case 'discard':
        log(`${who(p)} discards down to 3 cards.`, 'sys');
        refresh(); renderHand();
        break;
      case 'end':
        table.clearPick();
        refresh();
        if (d.winner) showEnd(d.winner, d.reason);
        break;
    }
  }
}

// ------------------------------------------------------------------ a human at this browser

class HumanAgent {
  constructor(g) { this.game = g; this.pendingEnd = null; }

  beforeRoll() {
    return new Promise((resolve) => {
      showDie(0, true);
      setPrompt('Your turn: click the die to roll.');
      $('#die').onclick = () => { $('#die').onclick = null; $('#die').classList.remove('rollable'); resolve(true); };
    });
  }

  chooseCard({ me, face }) {
    const g = this.game;
    return new Promise((resolve) => {
      const done = (v) => { renderHand(); table.clearPick(); resolve(v); };
      const plain = () => {
        const opts = routes(g.board, g.walls, me.pos, face);
        table.setPickable('space', [...opts.keys()], (hit) => { this.pendingEnd = hit.id; done(null); });
        setPrompt(`You rolled <b>${face}</b>${face === 1 ? ' (you also move a wall after moving)' : ''}. Click a highlighted space to move, or play a card from your hand first.`);
        renderHand(live);
      };
      const targets = () => {
        const out = [];
        for (const t of g.players) if (t.id !== me.id && hatTotal(t) > 1) t.hats.forEach((n, c) => n && out.push({ t, c }));
        return out;
      };
      const live = {
        can: (type) => type === 'fairWind' || type === 'crossWall' || type === 'dropAnchor' || (type === 'adamastor' && targets().length > 0),
        pick: (type, i) => {
          table.clearPick();
          renderHand();
          if (type === 'fairWind') {
            const bs = [{ label: `+1 (move ${face + 1})`, onClick: () => done({ index: i, delta: 1 }) }];
            if (face > 1) bs.push({ label: `−1 (move ${face - 1})`, onClick: () => done({ index: i, delta: -1 }) });
            bs.push({ label: 'Back', ghost: true, onClick: plain });
            setPrompt('Fair wind: add or take 1?', bs);
          } else if (type === 'crossWall') {
            done({ index: i });
          } else if (type === 'dropAnchor') {
            const cs = spaceColours(g.board.spaces[me.pos]);
            setPrompt(cs.length ? "Drop anchor: you won't move, and you draw here." : 'Drop anchor here gives no card: you are on a grey link space.',
              [{ label: 'Drop anchor', onClick: () => done({ index: i }) }, { label: 'Back', ghost: true, onClick: plain }]);
          } else if (type === 'adamastor') {
            const bs = targets().map(({ t, c }) => ({ label: `${swatch(c)}${esc(nameOf(t))}`, onClick: () => done({ index: i, target: t.id, colour: c }) }));
            bs.push({ label: 'Back', ghost: true, onClick: plain });
            setPrompt('Adamastor: which hat do you take? (Then you move your normal roll.)', bs);
          }
        },
      };
      plain();
    });
  }

  chooseMove({ options, steps }) {
    if (this.pendingEnd != null && options.has(this.pendingEnd)) {
      const e = this.pendingEnd; this.pendingEnd = null; return Promise.resolve(e);
    }
    this.pendingEnd = null;
    return new Promise((resolve) => {
      setPrompt(`Move <b>${steps}</b>: click a highlighted space.`);
      table.setPickable('space', [...options.keys()], (hit) => { table.clearPick(); resolve(hit.id); });
    });
  }

  async chooseWall() {
    const g = this.game;
    const pickEdge = (wall) => new Promise((resolve) => {
      setPrompt('Click a highlighted slot to put the wall there. Two walls can never be on the same stretch.');
      table.setPickable('edge', legalWallEdges(g.board, g.walls, wall), (hit) => { table.clearPick(); resolve({ wall, edge: hit.id }); });
    });
    if (g.walls[0] == null) return pickEdge(0);
    if (g.walls[1] == null) return pickEdge(1);
    const wall = await new Promise((resolve) => {
      setPrompt('You rolled the 1: click the wall you want to move.');
      table.setPickable('wall', [0, 1], (hit) => { table.clearPick(); resolve(hit.wall); });
    });
    return pickEdge(wall);
  }

  chooseColour({ colours }) {
    return new Promise((resolve) => {
      setPrompt('A hat card on a crossroads: which colour do you take?',
        colours.map((c) => ({ label: `${swatch(c)}(${this.game.bank[c]} left)`, onClick: () => resolve(c) })));
    });
  }

  chooseDiscard() {
    return new Promise((resolve) => {
      setPrompt('You have 4 cards. Click the one to throw away.');
      renderHand({ can: () => true, pick: (t, i) => { renderHand(); resolve(i); } });
    });
  }

  useShield({ attacker, colour }) {
    return new Promise((resolve) => {
      setPrompt(`${who(attacker)} plays the <b>Adamastor</b> on you, for your ${swatch(colour)} hat. Use your Shield?`,
        [{ label: 'Use the Shield', onClick: () => resolve(true) }, { label: 'Let them take it', ghost: true, onClick: () => resolve(false) }]);
    });
  }
}

// A human seat in a multiplayer game: decisions go through the sync channel.
// On the owner's browser they come from the HumanAgent; on the other they arrive over the network.
const METHODS = ['beforeRoll', 'chooseCard', 'chooseMove', 'chooseWall', 'chooseColour', 'chooseDiscard', 'useShield'];
function seatAgent(g, seat, local) {
  const human = new HumanAgent(g);
  const agent = {};
  for (const m of METHODS) {
    agent[m] = (ctx) => {
      if (!local) {
        const p = g.players[seat];
        if (m === 'beforeRoll') setPrompt(`Waiting for ${who(p)} to roll…`);
        else if (m === 'useShield') setPrompt(`Waiting for ${who(p)}: will they use a Shield?`);
        else setPrompt(`Waiting for ${who(p)}…`);
      }
      return sync.point(local ? () => Promise.resolve(human[m](ctx)) : null);
    };
  }
  return agent;
}

// ------------------------------------------------------------------ games

function showEnd(w, reason) {
  const rows = game.players.map((p) => {
    const hats = [];
    p.hats.forEach((n, c) => { for (let i = 0; i < n; i++) hats.push(hatIcon(c)); });
    const d = p.drawn;
    return `<tr><td>${who(p)}</td><td>${hats.join(' ')}</td><td>${d.hat}</td><td>${d.fairWind + d.dropAnchor + d.crossWall + d.shield + d.adamastor}</td></tr>`;
  }).join('');
  const title = w.id === mySeat ? 'You win!' : `${esc(w.name)} wins`;
  const again = net ? '' : '<button class="btn" id="again">Play again</button><button class="btn ghost" id="watch-again">Watch 5 bots</button>';
  $('#end-box').innerHTML = `<p class="kicker">Round ${game.round}, ${game.turns} turns</p><h2>${title}</h2>
    <p>${who(w)} won with ${esc(reason)}.</p>
    <table class="end-table"><tr><th>Player</th><th>Hats</th><th>Hat cards</th><th>Other cards</th></tr>${rows}</table>
    <div class="modes">${again}<button class="btn ghost" id="look">Look at the board</button></div>`;
  $('#end').hidden = false;
  if (!net) {
    $('#again').onclick = () => start({ mode: 'solo' });
    $('#watch-again').onclick = () => start({ mode: 'watch' });
  }
  $('#look').onclick = () => {
    $('#end').hidden = true;
    setPrompt(`${title}. <a href="#" id="reopen">Show the result again</a>`);
    $('#reopen').onclick = (e) => { e.preventDefault(); $('#end').hidden = false; };
  };
}

// mode: 'solo' (you + 4 bots), 'watch' (5 bots), 'net' (two humans + 3 bots; opts.seed, first, seat, names)
function start(opts) {
  session += 1;
  if (game) game.stopped = true;
  $('#start').hidden = true;
  $('#end').hidden = true;
  $('#log').innerHTML = '';
  hideBubble();
  table.clearPick();
  $('#die').classList.remove('show');

  let names, isBot;
  if (opts.mode === 'watch') {
    names = ['Ana', 'Bruno', 'Carla', 'Duarte', 'Eva']; isBot = [true, true, true, true, true]; mySeat = null;
  } else if (opts.mode === 'net') {
    names = [opts.names[0], 'Ana', opts.names[1], 'Bruno', 'Carla']; isBot = [false, true, false, true, true]; mySeat = opts.seat;
  } else {
    names = ['You', 'Ana', 'Bruno', 'Carla', 'Duarte']; isBot = [false, true, true, true, true]; mySeat = 0;
  }
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  game = new Game({ names, isBot, rng: seeded(seed), view: new PageView(session), firstPlayer: opts.first ?? null });
  if (opts.mode === 'net') {
    sync = new Sync((m) => net.send(m));
    net.onData = (m) => { if (m.t === 'd') sync.receive(m.i, m.v); };
  } else {
    sync = null;
  }
  const agents = game.players.map((p) => {
    if (p.isBot) return new BotAgent(game);
    if (opts.mode === 'net') return seatAgent(game, p.id, p.id === mySeat);
    return new HumanAgent(game);
  });
  game.run(agents).catch((e) => { console.error(e); log(`Something went wrong: ${esc(e.message)}`, 'sys'); });
}

// ------------------------------------------------------------------ multiplayer: invite by link

const PEER_PREFIX = 'beanies-tfc-';

function connectionWrapper(conn) {
  const w = { conn, onData: null, send: (m) => conn.open && conn.send(m) };
  conn.on('data', (m) => { if (w.onData) w.onData(m); });
  conn.on('close', () => {
    log('<b>Your friend disconnected.</b> The game is paused.', 'sys');
    setPrompt('Your friend disconnected. Start a new game to keep playing.');
  });
  return w;
}

function hostGame() {
  const name = ($('#my-name').value.trim() || 'Player 1').slice(0, 16);
  const code = Math.random().toString(36).slice(2, 8);
  const peer = new window.Peer(PEER_PREFIX + code);
  const link = `${location.origin}${location.pathname}?join=${code}`;
  $('#net-status').innerHTML = 'Setting up the room…';
  peer.on('open', () => {
    $('#net-status').innerHTML = `Send this link to your friend:<br><input id="share" readonly value="${link}"> <button class="btn ghost" id="copy">Copy</button><br><span class="note">Waiting for them to join. Keep this tab open.</span>`;
    $('#copy').onclick = () => { navigator.clipboard.writeText(link); $('#copy').textContent = 'Copied'; };
  });
  peer.on('error', (e) => { $('#net-status').textContent = `Couldn't set up the room (${e.type}). Try again.`; });
  peer.on('connection', (conn) => {
    conn.on('open', () => {
      net = connectionWrapper(conn);
      net.onData = (m) => {
        if (m.t === 'hello') {
          const seed = Math.floor(Math.random() * 2 ** 31);
          const first = Math.floor(Math.random() * 5);
          const names = [name, (m.name || 'Player 2').slice(0, 16)];
          net.send({ t: 'start', seed, first, names });
          start({ mode: 'net', seed, first, seat: 0, names });
        }
      };
    });
  });
}

function joinGame(code) {
  const name = ($('#my-name').value.trim() || 'Player 2').slice(0, 16);
  const peer = new window.Peer();
  $('#net-status').textContent = 'Connecting…';
  peer.on('error', (e) => { $('#net-status').textContent = `Couldn't connect (${e.type}). Ask your friend for a new link.`; });
  peer.on('open', () => {
    const conn = peer.connect(PEER_PREFIX + code, { reliable: true });
    conn.on('open', () => {
      net = connectionWrapper(conn);
      net.onData = (m) => { if (m.t === 'start') start({ mode: 'net', seed: m.seed, first: m.first, seat: 2, names: m.names }); };
      net.send({ t: 'hello', name });
      $('#net-status').textContent = 'Connected. Starting…';
    });
  });
}

// ------------------------------------------------------------------ controls

$('#play-btn').onclick = () => start({ mode: 'solo' });
$('#watch-btn').onclick = () => start({ mode: 'watch' });
$('#friend-btn').onclick = () => { $('#net-box').hidden = false; $('#host-btn').hidden = false; $('#join-btn').hidden = true; };
$('#host-btn').onclick = hostGame;
$('#new-btn').onclick = () => {
  if (net) { if (confirm('Leave this game with your friend?')) location.href = location.pathname; return; }
  $('#start').hidden = false;
};
$('#rules-btn').onclick = () => { $('#rules').hidden = false; };
$('#rules .close').onclick = () => { $('#rules').hidden = true; };
$('#rules').onclick = (e) => { if (e.target.id === 'rules') $('#rules').hidden = true; };
for (const b of document.querySelectorAll('.speed button')) {
  b.onclick = () => {
    speed = Number(b.dataset.speed);
    table.speed = speed;
    document.querySelectorAll('.speed button').forEach((x) => x.classList.toggle('on', x === b));
  };
}
$('#auto').onchange = (e) => {
  auto = e.target.checked;
  const btn = document.querySelector('#choices button');
  if (auto && btn && btn.textContent.startsWith('Let ')) btn.click();
};
$('#view-btn').onclick = () => {
  if (!table3d) return;
  const toFlat = table === table3d;
  const home = mySeat != null && game ? game.players[mySeat].home : 0;
  const pending = table.onPick ? { kind: table.pickKind, ids: table.pickIds, cb: table.onPick } : null;
  table.clearPick();
  table = toFlat ? flat : table3d;
  table.speed = speed;
  $('#stage').hidden = toFlat;
  $('#flat').toggleAttribute('hidden', !toFlat); // an SVG has no .hidden property
  if (game) { table.build(game, mySeat); table.setView(toFlat ? '2d' : '3d', home); }
  if (pending) table.setPickable(pending.kind, pending.ids, pending.cb);
  $('#view-btn').textContent = toFlat ? '3D' : 'Flat 2D';
};
$('#hand-wrap').hidden = true;

const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $('#net-box').hidden = false;
  $('#host-btn').hidden = true;
  $('#join-btn').hidden = false;
  $('#start .modes').hidden = true;
  $('#start .lede').textContent = 'A friend invited you to a game of Beanies: the two of you and three bots.';
  $('#join-btn').onclick = () => joinGame(joinCode);
}
window.__beanies = { get game() { return game; }, table };
