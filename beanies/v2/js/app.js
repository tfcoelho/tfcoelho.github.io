// Beanies v2: the page. Connects the rules engine, the bots, the board and the panel.
// Multiplayer: both browsers run the same game from the same seed (lockstep) and only send each
// other their decisions and "next turn" clicks, over PeerJS.
import { Game, COLORS, RULES, hatTotal, spaceColours, seeded, bloomers, freeEdges, woolTotal } from './engine.js';
import { BotAgent, goal, objection } from './bots.js';
import { Table2, Flat2 } from './views.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bg = (c) => `style="background:${COLORS[c].hex}"`;
const swatch = (c) => `<span class="sw" ${bg(c)} role="img" aria-label="${COLORS[c].name}" title="${COLORS[c].name}"></span>`;
const hatIcon = (c) => `<span class="hat" ${bg(c)} role="img" aria-label="${COLORS[c].name} hat" title="${COLORS[c].name} hat"></span>`;
const yarn = (c) => `<span class="yarn" ${bg(c)}></span>`;
const dotsHtml = (text) => esc(text).replace(/\[c(\d)\]/g, (_, c) => swatch(+c));

// Two boards: 3D (three.js) and flat 2D (SVG). `table` is whichever is showing.
let table3d = null;
try { table3d = new Table2($('#stage')); } catch (e) { console.warn('No WebGL', e); }
const flat = new Flat2($('#flat'));
let table = table3d || flat;
if (!table3d) { $('#stage').hidden = true; $('#flat').removeAttribute('hidden'); $('#view-btn').hidden = true; }

let speed = 1;
let auto = false;
let game = null;
let session = 0; // bumps on every new game, so old async turns stop talking
let mySeat = null; // the seat this browser plays, or null when watching
let net = null; // multiplayer connection, if any
let sync = null; // lockstep decision channel

const nameOf = (p) => (p.id === mySeat ? 'You' : p.name);
const who = (p) => `<span class="who" style="color:${COLORS[p.home].hex}">${esc(nameOf(p))}</span>`;
const verb = (p, s) => (p.id === mySeat ? s : /(o|s)$/.test(s) ? `${s}es` : `${s}s`); // you go, Ana goes
const whose = (p) => (p.id === mySeat ? who(p).replace('>You<', '>Your<') : `${who(p)}'s`);
const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || 'nobody');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms / speed));

// ------------------------------------------------------------------ lockstep sync

// Every decision a human makes, and every "next turn" click, is a numbered sync point.
// Both browsers reach the same points in the same order. The browser that owns a point
// produces the value and sends it; the other waits for it. Points anyone may answer
// (the "next turn" button) take whichever answer comes first.
class Sync {
  constructor(send) { this.send = send; this.n = 0; this.got = new Map(); this.waiters = new Map(); }
  receive(i, v) {
    if (this.waiters.has(i)) this.waiters.get(i)(v); else if (i >= this.n) this.got.set(i, v);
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

const shown = new Map(); // last drawn contents of each cell, to flash the ones that change

function renderPlayers() {
  if (!game) return;
  $('#players').innerHTML = game.players.map((p) => {
    const tag = p.isBot ? 'bot' : p.id === mySeat ? 'you' : 'friend';
    const cells = COLORS.map((col, c) => {
      const h = p.hats[c], w = p.wool[c], key = `${p.id}/${c}`, now = `${h}/${w}`;
      const up = shown.has(key) && shown.get(key) !== now;
      shown.set(key, now);
      const balls = Array.from({ length: Math.max(RULES.woolPerHat, w) }, (_, i) => `<span class="yarn ${i < w ? '' : 'none'}" ${bg(c)}></span>`);
      const wool = w > 5 ? `${yarn(c)}<span class="times">×${w}</span>` : balls.join('');
      return `<div class="cell ${up ? 'up' : ''}" title="${col.name}: ${h} hat${h === 1 ? '' : 's'}, ${w} wool">
        <div class="row">${h ? hatIcon(c) : '<span class="hat none"></span>'}${h > 1 ? `<span class="times">×${h}</span>` : ''}</div><div class="row">${wool}</div></div>`;
    }).join('');
    return `<div class="player ${p.id === game.current && !game.winner ? 'now' : ''}">
      <span class="dot" ${bg(p.home)}></span><span class="name">${esc(nameOf(p))}<small>${tag}</small></span>
      <span class="left">${planLine(p)}</span><div class="cells">${cells}</div></div>`;
  }).join('');
  $('#round').textContent = `Round ${game.round}`;
}

function planLine(p) {
  const g = goal(p, game.bank);
  if (game.winner === p) return 'won';
  if (g.d >= 99) return 'collecting hats';
  if (g.d === 0) return 'can win next turn';
  return `${g.d} wool to go${g.five >= 0 ? ', five alike' : ''}`;
}

function log(html, cls = '') {
  const li = document.createElement('li');
  li.className = cls;
  li.innerHTML = html;
  $('#log').appendChild(li);
  $('#log').scrollTop = $('#log').scrollHeight;
}

function setPrompt(html, buttons = []) {
  $('#prompt').innerHTML = html;
  const box = $('#choices');
  box.innerHTML = '';
  for (const b of buttons) {
    const el = document.createElement('button');
    el.innerHTML = b.label;
    if (b.ghost) el.className = 'ghost';
    el.onclick = () => { box.innerHTML = ''; b.onClick(); };
    box.appendChild(el);
  }
}

const bloomText = (g, left) => {
  if (left > 5) return g.withWalls ? 'Nothing blooms, move your wall' : 'Nothing blooms';
  return list(bloomers(g, left - 1).map((p) => esc(nameOf(p))));
};

// Both dice. `die` is the one that moves; before choosing it is null and each die shows what would
// bloom if you left it. `onPick` makes them clickable.
function showDice(dice, die = null, onPick = null, rolling = false) {
  const box = $('#dice');
  box.innerHTML = '';
  dice.forEach((d, i) => {
    const b = document.createElement('button');
    const blooms = die != null && i !== die && d <= 5;
    b.className = `die ${i === die ? 'on' : ''} ${blooms ? `bloom ${COLORS[d - 1].key}` : ''} ${rolling ? 'rolling' : ''}`;
    const text = die == null ? (onPick ? `<b>Move ${d}</b>${dice[1 - i] > 5 ? 'nothing blooms' : `${swatch(dice[1 - i] - 1)} blooms`}` : '')
      : i === die ? `<b>Move ${d}</b>` : `<b>${d > 5 ? 'No bloom' : `${swatch(d - 1)} blooms`}</b>${d > 5 ? '' : 'the other die'}`;
    b.innerHTML = `<span class="face" ${blooms ? bg(d - 1) : ''}>${d}</span><span>${text}</span>`;
    b.disabled = !onPick;
    if (onPick) b.onclick = () => onPick(i);
    box.appendChild(b);
  });
}

// a little "+1 wool" (or hat) that floats up from a figure, on either board
function plus(p, icon, text = '+1') {
  const s = table.screenOf(p.id), el = document.createElement('div');
  el.className = 'plus';
  el.innerHTML = `${icon}${text}`;
  el.style.left = `${s.x}px`; el.style.top = `${Math.max(70, s.y)}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

// thought bubble that follows a pawn and stays until the next turn
let bubbleFor = null;
const followBubble = (board) => () => {
  if (bubbleFor == null || board !== table) return;
  const s = table.screenOf(bubbleFor), b = $('#bubble');
  // keep it on screen: below the top bar and off the edges of the board
  const half = b.offsetWidth / 2 + 8, right = $('#panel').offsetLeft || window.innerWidth;
  b.style.left = `${Math.min(Math.max(s.x, half), right - half)}px`;
  b.style.top = `${Math.max(s.y, b.offsetHeight + 56)}px`;
};
for (const t of [table3d, flat]) if (t) t.followers.push(followBubble(t));
function bubble(p, text) {
  bubbleFor = p.id;
  $('#bubble').innerHTML = `<b style="color:${COLORS[p.home].hex}">${esc(nameOf(p))}</b>${dotsHtml(text)}`;
  $('#bubble').hidden = false;
}
function hideBubble() { bubbleFor = null; $('#bubble').hidden = true; }

// "Let X play": the player decides when each bot turn starts.
function gate(p) {
  const produce = () => new Promise((resolve) => {
    if (auto) { setTimeout(() => resolve('go'), 500 / speed); return; }
    setPrompt(`Next: ${who(p)}.`, [{ label: `Let ${esc(nameOf(p))} play ▶`, onClick: () => resolve('go') }]);
  });
  return sync ? sync.point(produce) : produce();
}

// ------------------------------------------------------------------ the view: narrates game events

const swap = (o) => `${swatch(o.give)} for ${swatch(o.get)}`;

class PageView {
  constructor(id) { this.id = id; }
  async event(type, d) {
    if (this.id !== session) return new Promise(() => {}); // a game that was left behind stops here
    const p = d.player;
    switch (type) {
      case 'start':
        shown.clear();
        table.build(game, mySeat);
        table.setView(table === flat ? '2d' : '3d', mySeat != null ? game.players[mySeat].home : 0);
        renderPlayers();
        log(`${who(game.players[game.first])} ${verb(game.players[game.first], 'go')} first.`, 'sys');
        break;
      case 'round':
        log(`Round ${d.round}`, 'round');
        renderPlayers();
        break;
      case 'turn':
        renderPlayers();
        if (p.isBot) await gate(p);
        hideBubble();
        $('#dice').innerHTML = '';
        if (p.isBot) setPrompt(`${who(p)} is playing.`);
        break;
      case 'roll':
        showDice(d.dice, null, null, true);
        log(`${who(p)} ${verb(p, 'roll')} ${d.dice[0]} and ${d.dice[1]}.`, 'sys');
        await sleep(p.isBot ? 600 : 250);
        break;
      case 'think':
        bubble(p, d.text);
        log(`${who(p)}: ${dotsHtml(d.text)}`, 'think');
        await sleep(Math.min(2400, 900 + d.text.length * 18));
        break;
      case 'choose':
        showDice(d.dice, d.die);
        break;
      case 'toll':
        renderPlayers();
        plus(d.owner, yarn(d.colour));
        log(`${who(p)} ${verb(p, 'cross')} ${whose(d.owner)} wall and ${verb(p, 'pay')} ${swatch(d.colour)}.`);
        await sleep(500);
        break;
      case 'move':
        table.clearPick();
        await table.movePawn(game, p.id, d.path);
        break;
      case 'wool':
        renderPlayers();
        plus(p, yarn(d.colour));
        log(`${who(p)} ${verb(p, 'land')} on ${swatch(d.colour)} and ${verb(p, 'take')} 1 wool.`);
        await sleep(700);
        break;
      case 'nowool':
        log(`${who(p)} ${verb(p, 'land')} on a grey space: no wool.`, 'sys');
        await sleep(300);
        break;
      case 'bloom': {
        table.glow(d.colour, 1300 / Math.min(speed, 2));
        renderPlayers();
        for (const q of d.who) plus(q, yarn(d.colour));
        const mine = d.who.some((q) => q.id === mySeat);
        log(`${swatch(d.colour)} blooms: 1 wool for ${list(d.who.map(who))}.`, mine && p.id !== mySeat ? 'mine' : '');
        await sleep(1200);
        break;
      }
      case 'nobloom':
        log('The other die is a 6: nothing blooms.', 'sys');
        break;
      case 'wall':
        table.syncWalls(game);
        log(`${who(p)} ${verb(p, 'move')} ${p.id === mySeat ? 'your' : 'their'} wall.`, 'sys');
        await sleep(400);
        break;
      case 'offer':
        if (!d.partner.isBot && d.partner.id === mySeat) break;
        if (p.isBot || !d.partner.isBot) setPrompt(`${who(p)} ${verb(p, 'offer')} ${who(d.partner)} ${swap(d)}.`);
        break;
      case 'trade':
        renderPlayers();
        plus(p, yarn(d.get)); plus(d.partner, yarn(d.give));
        log(`Trade: ${who(p)} ${verb(p, 'give')} ${who(d.partner)} ${swatch(d.give)} for ${swatch(d.get)}.`);
        await sleep(900);
        break;
      case 'refused':
        log(`${who(d.partner)} ${verb(d.partner, 'turn')} down ${who(p)}: ${swap(d)}.`, 'sys');
        await sleep(300);
        break;
      case 'knit':
        table.sync(game); renderPlayers();
        plus(p, hatIcon(d.colour), 'new hat');
        log(`<b>${who(p)} ${verb(p, 'knit')} a ${swatch(d.colour)} hat!</b>`);
        await sleep(1000);
        break;
      case 'end':
        table.clearPick();
        renderPlayers();
        if (d.winner) showEnd(d.winner, d.reason);
        break;
    }
  }
}

// ------------------------------------------------------------------ a human at this browser

class HumanAgent {
  constructor(g) { this.game = g; }

  beforeRoll() {
    return new Promise((resolve) => {
      setPrompt('Your turn.');
      $('#dice').innerHTML = '<button id="roll">Roll the dice</button>';
      $('#roll').onclick = () => { $('#dice').innerHTML = ''; resolve(true); };
    });
  }

  choosePlay({ me, dice, options }) {
    const g = this.game;
    return new Promise((resolve) => {
      const pick = (die) => {
        showDice(dice, die, pick);
        const left = dice[1 - die];
        const gift = left > 5 ? `${bloomText(g, left)}.` : `${swatch(left - 1)} blooms for ${bloomText(g, left)}, and for you if you end there.`;
        const mine = left <= 5 && me.hats[left - 1] > 0;
        setPrompt(`Click a highlighted space to move <b>${dice[die]}</b>.<br>${mine ? gift.replace(', and for you if you end there', '') : gift}${dice[0] === dice[1] ? '' : '<br><span class="note">Click the other die to swap.</span>'}`);
        table.setPickable('space', [...options[die].keys()], (hit) => { table.clearPick(); showDice(dice, die); setPrompt(''); resolve({ die, end: hit.id }); });
      };
      if (dice[0] === dice[1]) { pick(0); return; }
      showDice(dice, null, pick);
      setPrompt(`Which die moves you? The other one blooms.${[0, 1].map((i) => `<br><span class="note">Move ${dice[i]}: ${dice[1 - i] > 5 ? bloomText(g, 6).toLowerCase() : `${swatch(dice[1 - i] - 1)} wool for ${bloomText(g, dice[1 - i])}`}</span>`).join('')}`);
    });
  }

  chooseColour({ colours }) {
    return new Promise((resolve) => {
      setPrompt('A crossroads: which wool do you take?', colours.map((c) => ({ label: `${swatch(c)}${COLORS[c].name}`, onClick: () => resolve(c) })));
    });
  }

  chooseToll({ colours, owner }) {
    return new Promise((resolve) => {
      setPrompt(`You cross ${who(owner)}'s wall. Which wool do you pay with?`, colours.map((c) => ({ label: `${swatch(c)}${COLORS[c].name}`, onClick: () => resolve(c) })));
    });
  }

  chooseWall() {
    return new Promise((resolve) => {
      setPrompt('Nothing blooms, so you move your wall: click a highlighted slot.');
      table.setPickable('edge', freeEdges(this.game), (hit) => { table.clearPick(); setPrompt(''); resolve(hit.id); });
    });
  }

  chooseTrade({ me, refused }) {
    const g = this.game, others = g.players.filter((p) => p !== me && woolTotal(p) > 0);
    if (!woolTotal(me) || !others.length) return Promise.resolve(null);
    return new Promise((resolve) => {
      let give = null, get = null;
      const draw = () => {
        const box = $('#choices');
        const row = (kind, has, sel, other) => COLORS.map((col, c) => `<button class="pickw ${sel === c ? 'on' : ''}" data-${kind}="${c}" aria-label="${kind} ${col.name}" aria-pressed="${sel === c}" ${has(c) && other !== c ? '' : 'disabled'}>${yarn(c)}</button>`).join('');
        let ask = '';
        if (give != null && get != null) {
          ask = others.filter((p) => p.wool[get] > 0).map((p) => {
            const no = p.isBot ? objection(g, p, me, get, give) : refused.some((o) => o.partner === p.id && o.give === give && o.get === get) ? 'said no' : '';
            return `<button class="ask" data-ask="${p.id}" ${no ? 'disabled' : ''}>${no ? `${esc(p.name)}: ${no}` : p.isBot ? `Trade with ${esc(p.name)}` : `Ask ${esc(p.name)}`}</button>`;
          }).join('');
        }
        box.innerHTML = `<div class="trade"><span>You give</span><div class="opts">${row('give', (c) => me.wool[c] > 0, give, get)}</div>
          <span>You get</span><div class="opts">${row('get', (c) => others.some((p) => p.wool[c] > 0), get, give)}</div></div>
          ${ask ? `<div class="opts trade-who">${ask}</div>` : ''}<button class="end ${ask ? 'ghost' : ''}">End my turn</button>`;
        for (const b of box.querySelectorAll('[data-give]')) b.onclick = () => { give = give === +b.dataset.give ? null : +b.dataset.give; draw(); };
        for (const b of box.querySelectorAll('[data-get]')) b.onclick = () => { get = get === +b.dataset.get ? null : +b.dataset.get; draw(); };
        for (const b of box.querySelectorAll('[data-ask]')) b.onclick = () => { setPrompt('Waiting for an answer…'); resolve({ partner: +b.dataset.ask, give, get }); };
        box.querySelector('.end').onclick = () => { setPrompt('Your turn is over.'); resolve(null); };
      };
      setPrompt(refused.length ? 'They said no. Try someone else, or end your turn.' : 'You may trade 1 wool for 1 wool.');
      draw();
    });
  }

  acceptTrade({ from, give, get }) {
    return new Promise((resolve) => {
      const done = (v) => { setPrompt(`${who(from)} is playing.`); resolve(v); };
      setPrompt(`${who(from)} offers you 1 ${swatch(get)} for 1 of your ${swatch(give)}.`, [
        { label: 'Trade', onClick: () => done(true) }, { label: 'No, thanks', ghost: true, onClick: () => done(false) }]);
    });
  }
}

// A human seat in a multiplayer game: decisions go through the sync channel.
// On the owner's browser they come from the HumanAgent; on the other they arrive over the network.
const METHODS = ['beforeRoll', 'choosePlay', 'chooseColour', 'chooseToll', 'chooseWall', 'chooseTrade', 'acceptTrade'];
function seatAgent(g, seat, local) {
  const human = new HumanAgent(g), agent = {};
  for (const m of METHODS) {
    agent[m] = (ctx) => {
      if (!local) setPrompt(`Waiting for ${who(g.players[seat])}${m === 'beforeRoll' ? ' to roll' : m === 'acceptTrade' ? ' to answer' : ''}…`);
      return sync.point(local ? () => Promise.resolve(human[m](ctx)) : null);
    };
  }
  return agent;
}

// ------------------------------------------------------------------ games

function showEnd(w, reason) {
  const rows = game.players.map((p) => `<tr><td>${who(p)}</td><td>${p.hats.map((n, c) => hatIcon(c).repeat(n)).join(' ')}</td><td>${p.got.land}</td><td>${p.got.own}</td><td>${p.got.others}</td><td>${p.got.trades}</td></tr>`).join('');
  const title = w.id === mySeat ? 'You win!' : `${esc(w.name)} wins`;
  const again = net ? '' : '<button class="btn" id="again">Play again</button>';
  $('#end-box').innerHTML = `<p class="kicker">Round ${game.round}, ${game.turns} turns</p><h2>${title}</h2>
    <p>${who(w)} won with ${esc(reason)}.</p>
    <table class="end-table"><tr><th>Player</th><th>Hats</th><th>Wool from landing</th><th>Own blooms</th><th>Others' blooms</th><th>Trades</th></tr>${rows}</table>
    <div class="modes">${again}<button class="btn ghost" id="look">Look at the board</button></div>`;
  $('#end').hidden = false;
  if (!net) $('#again').onclick = () => start({ mode: mySeat == null ? 'watch' : 'solo', walls: game.withWalls });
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
  for (const id of ['#start', '#end']) $(id).hidden = true;
  $('#log').innerHTML = '';
  $('#dice').innerHTML = '';
  setPrompt('');
  hideBubble();
  table.clearPick();

  let names, isBot;
  if (opts.mode === 'watch') {
    names = ['Ana', 'Bruno', 'Carla', 'Duarte', 'Eva']; isBot = [true, true, true, true, true]; mySeat = null;
  } else if (opts.mode === 'net') {
    names = [opts.names[0], 'Ana', opts.names[1], 'Bruno', 'Carla']; isBot = [false, true, false, true, true]; mySeat = opts.seat;
  } else {
    names = ['You', 'Ana', 'Bruno', 'Carla', 'Duarte']; isBot = [false, true, true, true, true]; mySeat = 0;
  }
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  game = new Game({ names, isBot, rng: seeded(seed), view: new PageView(session), firstPlayer: opts.first ?? null, walls: !!opts.walls });
  sync = null;
  if (opts.mode === 'net') {
    sync = new Sync((m) => net.send(m));
    net.onData = (m) => { if (m.t === 'd') sync.receive(m.i, m.v); };
  }
  const agents = game.players.map((p) => (p.isBot ? new BotAgent(game) : opts.mode === 'net' ? seatAgent(game, p.id, p.id === mySeat) : new HumanAgent(game)));
  game.run(agents).catch((e) => { console.error(e); log(`Something went wrong: ${esc(e.message)}`, 'sys'); });
}

// ------------------------------------------------------------------ multiplayer: invite by link

const PEER_PREFIX = 'beanies-v2-tfc-';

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
  $('#net-status').textContent = 'Setting up the room…';
  peer.on('open', () => {
    $('#net-status').innerHTML = `Send this link to your friend:<br><input id="share" readonly value="${link}"> <button class="btn ghost" id="copy">Copy</button><br><span class="note">Waiting for them to join. Keep this tab open.</span>`;
    $('#copy').onclick = () => { navigator.clipboard.writeText(link); $('#copy').textContent = 'Copied'; };
  });
  peer.on('error', (e) => { $('#net-status').textContent = `Couldn't set up the room (${e.type}). Try again.`; });
  peer.on('connection', (conn) => {
    if (net) { conn.on('open', () => conn.close()); return; } // the room is taken
    conn.on('open', () => {
      net = connectionWrapper(conn);
      net.onData = (m) => {
        if (m.t !== 'hello') return;
        const o = { seed: Math.floor(Math.random() * 2 ** 31), first: Math.floor(Math.random() * 5), names: [name, String(m.name || 'Player 2').slice(0, 16)], walls: $('#walls').checked };
        net.send({ t: 'start', ...o });
        start({ mode: 'net', seat: 0, ...o });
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
      net.onData = (m) => { if (m.t === 'start') start({ mode: 'net', seat: 2, seed: m.seed, first: m.first, names: m.names.map(String), walls: m.walls }); };
      net.send({ t: 'hello', name });
      $('#net-status').textContent = 'Connected. Starting…';
    });
  });
}

// ------------------------------------------------------------------ controls

$('#play-btn').onclick = () => start({ mode: 'solo', walls: $('#walls').checked });
$('#watch-btn').onclick = () => start({ mode: 'watch', walls: $('#walls').checked });
$('#friend-btn').onclick = () => { $('#net-box').hidden = false; };
$('#host-btn').onclick = hostGame;
$('#new-btn').onclick = () => {
  if (net) { if (confirm('Leave this game with your friend?')) location.href = location.pathname; return; }
  $('#start').hidden = false;
};
$('#die-key').innerHTML = COLORS.map((_, c) => `${c + 1} ${swatch(c)}`).join(', ');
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

const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) {
  $('#net-box').hidden = false;
  $('#host-btn').hidden = true;
  $('#join-btn').hidden = false;
  $('#start .modes').hidden = true;
  $('.option').hidden = true;
  $('#start .lede').textContent = 'A friend invited you to a game of Beanies: the two of you and three bots.';
  $('#join-btn').onclick = () => joinGame(joinCode);
}
window.__beanies = { get game() { return game; }, get table() { return table; } };
