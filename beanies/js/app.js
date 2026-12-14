// Beanies: the page. Connects the rules engine, the bots, the 3D table and the panel.
import {
  Game, COLORS, RULES, CARD_INFO, routes, legalWallEdges, describeSpace, spaceColours,
  hatTotal, colourCount,
} from './engine.js';
import { BotAgent } from './bots.js';
import { Table } from './view3d.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const swatch = (c) => `<span class="sw" style="background:${COLORS[c].hex}"></span>`;
const hatIcon = (c) => `<span class="hat" style="background:${COLORS[c].hex}" title="${COLORS[c].name}"></span>`;

let table;
try {
  table = new Table($('#stage'));
} catch (e) {
  $('#nogl').hidden = false;
  throw e;
}

let speed = 1;
let game = null;
let session = 0; // bumps on every new game, so old async turns stop talking
const HUMAN = 0;

// ------------------------------------------------------------------ panel

function renderPlayers() {
  if (!game) return;
  $('#players').innerHTML = game.players.map((p) => {
    const hats = [];
    p.hats.forEach((n, c) => { for (let i = 0; i < n; i++) hats.push(hatIcon(c)); });
    const tag = p.isBot ? 'bot' : 'you';
    const pend = p.pendingWin ? ' · <b style="color:var(--accent)">Beanies!</b>' : '';
    return `<div class="player ${p.id === game.current && !game.winner ? 'now' : ''}">
      <span class="dot" style="background:${COLORS[p.home].hex}"></span>
      <span class="name">${esc(p.name)}<small>${tag}</small></span>
      <span class="hats">${hats.join('')}</span>
      <span class="meta">${hatTotal(p)} hat${hatTotal(p) === 1 ? '' : 's'} · ${colourCount(p)} colour${colourCount(p) === 1 ? '' : 's'} · ${p.hand.length} card${p.hand.length === 1 ? '' : 's'} in hand${pend}</span>
    </div>`;
  }).join('');
  $('#round').textContent = `Round ${game.round} of ${RULES.rounds}`;
  $('#deckinfo').textContent = `${game.deck.length} cards in the deck`;
}

function renderHand(live = null) {
  const me = game && game.players.find((p) => !p.isBot);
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
  const me = game.players.find((p) => !p.isBot);
  const who = me || game.players[game.current];
  $('#stats-wrap h3').textContent = me ? 'Cards you drew this game' : `Cards ${who.name} drew`;
  const rows = Object.keys(CARD_INFO).map((t) => `<span>${CARD_INFO[t].name}</span><b>${who.drawn[t]}</b>`);
  const total = Object.values(who.drawn).reduce((a, b) => a + b, 0);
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
const who = (p) => `<span class="who" style="color:${COLORS[p.home].hex}">${esc(p.name)}</span>`;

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

function showDie(face) {
  const d = $('#die');
  d.innerHTML = face === 1 ? '1<small>wall</small>' : String(face);
  d.classList.add('show');
  d.classList.remove('rolling'); void d.offsetWidth; d.classList.add('rolling');
}

// thought bubble that follows a pawn
let bubbleFor = null;
table.followers.push(() => {
  if (bubbleFor == null) return;
  const s = table.screenOf(bubbleFor);
  const b = $('#bubble');
  b.style.left = `${s.x}px`;
  b.style.top = `${s.y}px`;
});
function bubble(p, text) {
  bubbleFor = p.id;
  $('#bubble').innerHTML = `<b style="color:${COLORS[p.home].hex}">${esc(p.name)} thinks</b>${esc(text)}`;
  $('#bubble').hidden = false;
}
function hideBubble() { bubbleFor = null; $('#bubble').hidden = true; }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms / speed));

// ------------------------------------------------------------------ the view: narrates game events

class PageView {
  constructor(id) { this.id = id; }
  live() { return this.id === session; }
  async event(type, d) {
    if (!this.live()) return;
    const p = d.player;
    switch (type) {
      case 'start':
        table.build(game);
        refresh(); renderHand();
        log(`${who(game.players[game.first])} goes first.`, 'sys');
        break;
      case 'round':
        log(`Round ${d.round}`, 'round');
        refresh();
        break;
      case 'turn':
        hideBubble();
        refresh();
        if (p.isBot) setPrompt(`${who(p)} is playing.`);
        await sleep(p.isBot ? 350 : 0);
        break;
      case 'roll':
        showDie(d.face);
        log(`${who(p)} rolls ${d.face}${d.face === 1 ? ' (wall)' : ''}.`, 'sys');
        await sleep(p.isBot ? 650 : 300);
        break;
      case 'think':
        bubble(p, d.text);
        log(`${who(p)}: ${esc(d.text)}`, 'think');
        await sleep(Math.min(5200, 1300 + d.text.length * 28));
        break;
      case 'play': {
        const extra = d.card === 'fairWind' ? ` (${d.choice.delta > 0 ? '+1' : '−1'})` : d.card === 'adamastor' ? ` on ${esc(game.players[d.choice.target].name)}` : '';
        log(`${who(p)} plays <b>${CARD_INFO[d.card].name}</b>${extra}.`);
        refresh(); if (!p.isBot) renderHand();
        await sleep(500);
        break;
      }
      case 'shield':
        log(`${who(p)} blocks it with a <b>Shield</b>.`);
        refresh(); renderHand();
        await sleep(700);
        break;
      case 'steal':
        log(`${who(p)} takes ${who(d.target)}'s ${swatch(d.colour)}${COLORS[d.colour].name} hat.`);
        table.sync(game); refresh();
        await sleep(800);
        break;
      case 'beanies':
        log(d.confirmed ? `${who(p)} still holds the set. <b>Beanies!</b>` : `${who(p)} shouts <b>"Beanies!"</b> The set counts at the start of their next turn, if they still hold it.`);
        refresh();
        await sleep(900);
        break;
      case 'move':
        hideBubble();
        table.clearPick();
        await table.movePawn(game, p.id, d.path);
        log(`${who(p)} moves to ${describeSpace(game.board, p.pos)}.`, 'sys');
        break;
      case 'wall':
        table.syncWalls(game);
        log(`${who(p)} moves a wall.`, 'sys');
        await sleep(500);
        break;
      case 'nodraw':
        log(`${who(p)} is on a grey link space: no card.`, 'sys');
        break;
      case 'hat':
        table.sync(game); refresh();
        log(`${who(p)} draws a hat card and takes a ${swatch(d.colour)}${COLORS[d.colour].name} hat.`);
        await sleep(700);
        break;
      case 'nohat':
        log(`${who(p)} draws a hat card, but there are no ${COLORS[d.colour].name} hats left.`);
        await sleep(500);
        break;
      case 'draw':
        log(p.isBot ? `${who(p)} draws a card and keeps it hidden.` : `You draw <b>${CARD_INFO[d.card].name}</b>.`, 'sys');
        refresh(); if (!p.isBot) renderHand();
        await sleep(300);
        break;
      case 'discard':
        log(`${who(p)} discards down to 3 cards.`, 'sys');
        refresh(); if (!p.isBot) renderHand();
        break;
      case 'end':
        hideBubble();
        table.clearPick();
        refresh();
        if (d.winner) showEnd(d.winner, d.reason);
        break;
    }
  }
}

// ------------------------------------------------------------------ you

class HumanAgent {
  constructor(g) { this.game = g; this.pendingEnd = null; }

  async chooseCard({ me, face }) {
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
            const bs = targets().map(({ t, c }) => ({ label: `${swatch(c)}${esc(t.name)}'s ${COLORS[c].name}`, onClick: () => done({ index: i, target: t.id, colour: c }) }));
            bs.push({ label: 'Back', ghost: true, onClick: plain });
            setPrompt('Adamastor: which hat do you take? (You then move your normal roll.)', bs);
          }
        },
      };
      plain();
    });
  }

  async chooseMove({ options, steps }) {
    if (this.pendingEnd != null && options.has(this.pendingEnd)) {
      const e = this.pendingEnd; this.pendingEnd = null; return e;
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

  async chooseColour({ colours }) {
    return new Promise((resolve) => {
      setPrompt('A hat card on a crossroads: which colour do you take?',
        colours.map((c) => ({ label: `${swatch(c)}${COLORS[c].name} (${this.game.bank[c]} left)`, onClick: () => resolve(c) })));
    });
  }

  async chooseDiscard({ me }) {
    return new Promise((resolve) => {
      setPrompt('You have 4 cards. Click the one to throw away.');
      renderHand({ can: () => true, pick: (t, i) => { renderHand(); resolve(i); } });
    });
  }

  async useShield({ attacker, colour }) {
    return new Promise((resolve) => {
      setPrompt(`${who(attacker)} plays the <b>Adamastor</b> on you, for your ${swatch(colour)}${COLORS[colour].name} hat. Use your Shield?`,
        [{ label: 'Use the Shield', onClick: () => resolve(true) }, { label: 'Let them take it', ghost: true, onClick: () => resolve(false) }]);
    });
  }
}

// ------------------------------------------------------------------ games

function showEnd(w, reason) {
  const me = game.players.find((p) => !p.isBot);
  const rows = game.players.map((p) => {
    const hats = [];
    p.hats.forEach((n, c) => { for (let i = 0; i < n; i++) hats.push(hatIcon(c)); });
    const d = p.drawn;
    return `<tr><td>${who(p)}</td><td>${hats.join(' ')}</td><td>${d.hat}</td><td>${d.fairWind + d.dropAnchor + d.crossWall + d.shield + d.adamastor}</td></tr>`;
  }).join('');
  const title = me ? (w.id === me.id ? 'You win!' : `${esc(w.name)} wins`) : `${esc(w.name)} wins`;
  $('#end-box').innerHTML = `<p class="kicker">Round ${game.round}, ${game.turns} turns</p><h2>${title}</h2>
    <p>${who(w)} won with ${esc(reason)}.</p>
    <table class="end-table"><tr><th>Player</th><th>Hats</th><th>Hat cards</th><th>Other cards</th></tr>${rows}</table>
    <div class="modes"><button class="btn" id="again">Play again</button><button class="btn ghost" id="watch-again">Watch 5 bots</button><button class="btn ghost" id="look">Look at the board</button></div>`;
  $('#end').hidden = false;
  $('#again').onclick = () => start(false);
  $('#watch-again').onclick = () => start(true);
  $('#look').onclick = () => { $('#end').hidden = true; setPrompt(`${title}. <a href="#" id="reopen">Show the result again</a>`); $('#reopen').onclick = (e) => { e.preventDefault(); $('#end').hidden = false; }; };
}

function start(watch) {
  session += 1;
  if (game) game.stopped = true;
  $('#start').hidden = true;
  $('#end').hidden = true;
  $('#log').innerHTML = '';
  hideBubble();
  table.clearPick();
  const names = watch ? ['Ana', 'Bruno', 'Carla', 'Duarte', 'Eva'] : ['You', 'Ana', 'Bruno', 'Carla', 'Duarte'];
  const isBot = names.map((n, i) => watch || i !== HUMAN);
  game = new Game({ names, isBot, view: new PageView(session) });
  const agents = game.players.map((p) => (p.isBot ? new BotAgent(game) : new HumanAgent(game)));
  game.run(agents).catch((e) => { console.error(e); log(`Something went wrong: ${esc(e.message)}`, 'sys'); });
}

// ------------------------------------------------------------------ controls

$('#play-btn').onclick = () => start(false);
$('#watch-btn').onclick = () => start(true);
$('#new-btn').onclick = () => { $('#start').hidden = false; };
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
$('#hand-wrap').hidden = true;
window.__beanies = { get game() { return game; }, table };
