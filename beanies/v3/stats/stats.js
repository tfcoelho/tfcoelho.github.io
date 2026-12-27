// Beanies v3: our games. Reads every saved game from the database and shows how each of us is doing,
// and a report for each game: places, dice, luck, robberies, and where the bot would have played differently.
import { loadGames } from '../js/db.js';
import { LANDS, PLAYERS } from '../js/board.js';
import { VERSION, GOLD } from '../js/engine.js';

const $ = (q) => document.querySelector(q), main = $('#main');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GOLDN = { explorer: 'Explorer', local: 'Local', shepherd: 'Shepherd', raider: 'Raider', merchant: 'Merchant' };
const chip = (seat, name) => `<span class="chip" style="background:${PLAYERS[seat].hex};color:${PLAYERS[seat].ink}">${esc(String(name)[0] || '?')}</span>`;
const hat = (c) => `<span class="hat" style="background:${LANDS[c].hex}" title="${LANDS[c].name} hat"></span>`;
const ball = (c) => `<span class="ball" style="background:${LANDS[c].hex}"></span>`;
const date = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const sign = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toString().replace('.', ',')}`;
const num = (x) => String(x).replace('.', ',');
const VERDICT = { luck: 'Luck', both: 'Luck and play', play: 'Play' };
const key = (name) => String(name).trim().toLowerCase();
const LINE = ['#c8402f', '#2f6fd0', '#2f7d4c', '#a05ec9', '#d08a16', '#1d1d1d'];

let games = [];
async function boot() {
  try { games = await loadGames(); } catch (e) {
    main.innerHTML = `<div class="w"><div class="empty"><h2>Can't read the games</h2><p>${esc(e.message)}</p><p class="s">Games played meanwhile wait in each browser and are sent once the database accepts them.</p></div></div>`; return;
  }
  addEventListener('hashchange', route); route();
}
function route() {
  const id = decodeURIComponent(location.hash.replace(/^#g-/, ''));
  const g = location.hash.startsWith('#g-') && games.find((x) => x.id === id);
  main.innerHTML = g ? report(g) : home(); scrollTo(0, 0);
  for (const f of draws) f(); draws = [];
}
let draws = [];
const later = (f) => draws.push(f);

// ------------------------------------------------------------------ home

function people() { // everyone who played as a person, with their result in each game
  const m = new Map();
  for (const g of games) for (const p of g.sum.players) if (p.human) {
    const k = key(p.name); if (!m.has(k)) m.set(k, { name: p.name, games: [] });
    m.get(k).games.push({ g, p });
  }
  return [...m.values()].sort((a, b) => b.games.length - a.games.length);
}
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
function home() {
  const ps = people();
  if (!games.length) return `<section class="hero"><div class="w"><h1>Our games</h1></div></section><div class="w"><div class="empty"><h2>No games yet</h2><p>Finish a game against the bots and it appears here, with a report of what happened. Write your name on the start screen, so your games are counted as yours.</p><a class="btn" href="../" style="justify-self:start;display:inline-flex;align-items:center;text-decoration:none">Play a game</a></div></div>`;
  const cards = ps.map((x, i) => {
    const gs = x.games, wins = gs.filter((y) => y.p.place === 1).length, sk = gs.map((y) => y.p.skill?.agree).filter((v) => v != null);
    const last = gs.slice(-8).map((y) => `<span class="tag" title="${esc(date(y.g.at))}">${y.p.place}º</span>`).join(' ');
    return `<div class="who"><h3><i style="width:14px;height:14px;border-radius:4px;background:${LINE[i % LINE.length]};display:inline-block"></i>${esc(x.name)}</h3>
      <div class="kpis"><div><b>${gs.length}</b><span>games</span></div><div><b>${wins}</b><span>wins</span></div><div><b>${num(avg(gs.map((y) => y.p.place)).toFixed(1))}º</b><span>average place</span></div><div><b>${sk.length ? Math.round(avg(sk)) : '–'}%</b><span>decisions like the bot's</span></div><div><b>${sign(+avg(gs.map((y) => y.p.luck.points)).toFixed(1))}</b><span>luck per game, in points</span></div><div><b>${num(avg(gs.map((y) => y.p.points)).toFixed(1))}</b><span>points per game</span></div></div>
      <p class="s">Last places: ${last}</p></div>`;
  }).join('');
  later(() => lines('#places', ps.map((x) => x.games.map((y) => y.p.place)), { min: 1, max: 5, invert: true, fmt: (v) => `${v}º`, names: ps.map((x) => x.name) }));
  later(() => lines('#agree', ps.map((x) => x.games.map((y) => y.p.skill?.agree ?? null)), { min: 0, max: 100, fmt: (v) => `${v}%`, names: ps.map((x) => x.name) }));
  const rows = [...games].reverse().map((g) => {
    const s = g.sum, w = s.players[s.winner], hs = s.players.map((p, i) => [p, i]).filter(([p]) => p.human);
    return `<tr><td><a href="#g-${encodeURIComponent(g.id)}">${esc(date(g.at))}</a></td><td>${hs.map(([p, i]) => `${chip(i, p.name)} ${esc(p.name)} <b>${p.place}º</b>`).join('<br>')}</td><td>${chip(s.winner, w.name)} ${esc(w.name)}</td><td class="n">${s.rounds}</td><td>${g.n}, ${g.level === 'learner' ? 'learning' : 'normal'}</td><td><span class="tag ${s.verdict.kind}">${VERDICT[s.verdict.kind]}</span></td></tr>`;
  }).join('');
  return `<section class="hero"><div class="w"><h1>${ps.length ? `${esc(ps.map((x) => x.name).join(' and '))}: ${games.length} game${games.length > 1 ? 's' : ''}` : 'Our games'}</h1><p>Every finished game against the bots. Open one to see where it was won and lost.</p></div></section>
  <div class="w"><div class="g3">${cards}</div></div>
  <section class="band"><div class="w g2">
    <div class="chart"><h3>Place in each game</h3><p class="s">Higher is better. 1º is a win.</p><svg id="places"></svg></div>
    <div class="chart"><h3>Decisions the bot would also have made</h3><p class="s">On your turn, how often you chose what the bot would. The bot is only a reference: it looks one move ahead and can be wrong.</p><svg id="agree"></svg></div>
  </div></section>
  <div class="w"><h2>All games</h2><div class="scroll"><table><tr><th>When</th><th>People</th><th>Winner</th><th class="n">Rounds</th><th>Players, bots</th><th>Why they won</th></tr>${rows}</table></div></div>`;
}

// series: arrays of values (null = missing); one line each, over game number
function lines(sel, series, { min, max, invert = false, fmt, names, colours, xlabel = 'game', last = null }) {
  const svg = $(sel); if (!svg) return;
  const draw = () => {
    const W = svg.clientWidth || 600, H = 230, L = 34, Rr = 76, T = 12, B = 26, len = Math.max(2, ...series.map((x) => x.length));
    const X = (i) => L + (W - L - Rr) * i / (len - 1), Y = (v) => { const t = (v - min) / (max - min); return T + (H - T - B) * (invert ? t : 1 - t); };
    let h = ''; const ticks = invert ? [1, 2, 3, 4, 5] : [min, (min + max) / 2, max];
    for (const t of ticks) h += `<line x1="${L}" x2="${W - Rr}" y1="${Y(t)}" y2="${Y(t)}" stroke="#e6dcc8"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${fmt(t)}</text>`;
    h += `<text x="${L}" y="${H - 4}">${xlabel} 1</text><text x="${W - Rr}" y="${H - 4}" text-anchor="end">${last || len}</text>`;
    const ends = [];
    series.forEach((vals, k) => {
      const c = colours ? colours[k] : LINE[k % LINE.length], pts = vals.map((v, i) => (v == null ? null : [X(i), Y(v)]));
      let d = ''; pts.forEach((p, i) => { if (p) d += `${d && pts[i - 1] ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; });
      h += `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>`;
      pts.forEach((p, i) => { if (p) h += `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="${c}" stroke="#fff" stroke-width="2"><title>${esc(names[k])}: ${fmt(vals[i])}</title></circle>`; });
      const lastI = vals.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0).pop();
      if (lastI != null) ends.push({ y: Y(vals[lastI]), x: X(lastI), c, n: names[k] });
    });
    ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
    for (const e of ends) h += `<text class="lab" x="${W - Rr + 8}" y="${e.y + 4}" style="fill:${e.c}">${esc(e.n)}</text>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = h;
  };
  draw(); new ResizeObserver(draw).observe(svg);
}

// ------------------------------------------------------------------ one game

function report(g) {
  const s = g.sum, P = s.players, n = P.length, w = P[s.winner], v = s.verdict, second = P[v.second];
  const nm = (i) => `${chip(i, P[i].name)} ${esc(P[i].name)}`;
  const why = v.kind === 'luck' ? `${esc(w.name)} was luckier than the others by about ${num(v.edge)} points, more than the ${v.margin}-point lead over ${esc(second.name)}. Luck decided this one.`
    : v.kind === 'both' ? `Luck helped ${esc(w.name)} by about ${num(v.edge)} points, but the lead over ${esc(second.name)} was ${v.margin}. Both luck and play counted.`
    : `${esc(w.name)} was ${v.edge > 0 ? `only a little luckier than the others (${sign(v.edge)} points)` : `no luckier than the others (${sign(v.edge)} points)`}, so the ${v.margin}-point lead came from how they played.`;
  const order = P.map((p, i) => i).sort((a, b) => P[a].place - P[b].place);
  const table = order.map((i) => { const p = P[i]; return `<tr><td class="n">${p.place}º</td><td>${nm(i)}${p.human ? '' : ' <span class="s">bot</span>'}</td><td class="n"><b>${p.points}</b></td><td style="white-space:nowrap">${p.hats.map((k, c) => hat(c).repeat(k)).join('') || '–'}</td><td>${p.golds.map((x) => GOLDN[x]).join(', ') || '–'}</td><td class="n">${p.hidden}</td><td class="n">${p.sheep}</td></tr>`; }).join('');
  later(() => lines('#rounds', P.map((_, i) => s.byRound.map((r) => r[i])), { min: 0, max: Math.max(9, ...s.byRound.flat()), fmt: (x) => Math.round(x), names: P.map((p) => p.name), colours: P.map((_, i) => (PLAYERS[i].hex === '#ffffff' ? '#9a9aa5' : PLAYERS[i].hex)), xlabel: 'round', last: 'end' }));
  // luck, as bars either side of zero
  const lmax = Math.max(1, ...P.map((p) => Math.abs(p.luck.points)));
  const luck = order.map((i) => { const L = P[i].luck, x = L.points, wd = 50 * Math.abs(x) / lmax; return `<div class="bar"><span>${nm(i)}</span><div class="track"><div class="zero" style="left:50%"></div><div class="fill" style="${x >= 0 ? `left:50%` : `left:${50 - wd}%`};width:${wd}%;background:${x >= 0 ? 'var(--good)' : 'var(--go)'}"></div><em style="left:${x >= 0 ? 50 + wd : 50}%;${x < 0 ? 'transform:translateX(0)' : ''}" title="dice ${sign(L.wool)} wool, hidden beanies ${sign(L.hidden)}, free cards ${sign(L.cards)}">${sign(x)}</em></div></div>`; }).join('');
  const luckWhy = order.map((i) => { const L = P[i].luck; return `<tr><td>${nm(i)}</td><td class="n">${sign(L.wool)}</td><td class="n">${sign(L.hidden)}</td><td class="n">${sign(L.cards)}</td><td class="n"><b>${sign(L.points)}</b></td></tr>`; }).join('');
  // dice
  const total = s.dice.reduce((a, b) => a + b, 0), dmax = Math.max(...s.dice, total / 6 * 1.3);
  const dice = s.dice.map((k, f) => `<div class="bar"><span>${f + 1} ${f < 5 ? `${ball(f)} ${LANDS[f].name}` : 'card'}</span><div class="track"><div class="fill" style="left:0;width:${100 * k / dmax}%;background:${f < 5 ? LANDS[f].hex : '#c8402f'}"></div><div class="ref" style="left:${100 * total / 6 / dmax}%"></div><em style="left:${100 * k / dmax}%">${k}</em></div></div>`).join('');
  // wool income
  const SRC = [['ownShears', 'your own shears', '#2f6fd0'], ['othersShears', "others' shears", '#7fa7e3'], ['raids', 'raids', '#c8402f'], ['cards', 'cards', '#e8b931']];
  const imax = Math.max(1, ...P.map((p) => SRC.reduce((a, [k]) => a + p.income[k], 0)));
  const income = order.map((i) => { const p = P[i], t = SRC.reduce((a, [k]) => a + p.income[k], 0); return `<div class="bar"><span>${nm(i)} <b>${t}</b></span><div class="stack" style="width:${100 * t / imax}%">${SRC.map(([k, l, c]) => (p.income[k] ? `<i style="flex:${p.income[k]};background:${c}" title="${l}: ${p.income[k]}"></i>` : '')).join('')}</div></div>`; }).join('');
  const robbed = order.map((i) => { const r = P[i].robbed; return `<tr><td>${nm(i)}</td><td class="n"><b>${r.times}</b></td><td class="n">${r.raidWool}</td><td class="n">${r.cardWool}</td><td class="n">${r.hats}</td><td class="n">${P[i].raids}</td><td class="n">${P[i].shields}</td></tr>`; }).join('');
  const A = [['SHEAR', 'Shear'], ['SHEEP', 'Sheep'], ['KNIT', 'Knit'], ['PAWN', 'Figure'], ['DRAW', 'Draw']], cardsPlayed = (a) => ['WOLF', 'SPRING', 'DYE', 'LAMB', 'WINTER', 'ADAMASTOR'].reduce((x, k) => x + (a[k] || 0), 0);
  const acts = order.map((i) => { const a = P[i].acts; return `<tr><td>${nm(i)}</td>${A.map(([k]) => `<td class="n">${a[k] || 0}</td>`).join('')}<td class="n">${cardsPlayed(a)}</td><td class="n">${P[i].trades}</td><td class="n">${P[i].drawn}</td></tr>`; }).join('');
  const golds = s.golds.map((x) => `<li>Round ${x.round}: ${nm(x.p)} becomes the ${GOLDN[GOLD[x.g]] || 'golden beanie'}${x.from >= 0 ? `, taken from ${esc(P[x.from].name)}` : ''}.</li>`).join('');
  const you = P.map((p, i) => [p, i]).filter(([p]) => p.human && p.skill).map(([p, i]) => `<div class="g2"><div class="st"><h3>${nm(i)}: ${p.skill.agree}% like the bot</h3><p>In ${p.skill.decisions} decisions on your turn, you chose what the bot would have in ${p.skill.agree}%. Its estimate of what the other choices cost you: about ${num(p.skill.loss)} points in all.</p><p class="s">The bot looks one move ahead and can be wrong, especially about plans that take several turns. Read these as "worth a second look", not as mistakes.</p></div>
    <div class="scroll"><table><tr><th class="n">Round</th><th>You chose</th><th>The bot would</th><th class="n">Points</th></tr>${p.skill.moments.map((m) => `<tr><td class="n">${m.round}</td><td>${esc(m.did)}</td><td>${esc(m.bot)}</td><td class="n">${num(m.loss)}</td></tr>`).join('') || '<tr><td colspan="4">No choice that the bot thought much worse.</td></tr>'}</table></div></div>`).join('');
  return `<section class="hero"><div class="w"><p><a href="./">← All games</a> · ${esc(date(g.at))} · ${n} players, ${g.level === 'learner' ? 'learning' : 'normal'} bots</p><h1>${esc(w.name)} won${s.timeUp ? ' on time' : ''} in round ${s.rounds}</h1>
    <div class="verdict"><b>${VERDICT[v.kind]}</b>${why}</div>${g.v !== VERSION ? `<p class="s" style="color:#dbe8e2">Played with the rules of ${esc(g.v)}; the page now has ${esc(VERSION)}.</p>` : ''}</div></section>
  <div class="w"><div class="scroll"><table><tr><th class="n">Place</th><th>Player</th><th class="n">Points</th><th>Hats</th><th>Golden beanies</th><th class="n">Hidden</th><th class="n">Sheep</th></tr>${table}</table></div>
    <div class="chart"><h3>Points at the start of each round</h3><p class="s">Hidden beanies included.</p><svg id="rounds"></svg></div></div>
  <section class="band"><div class="w g2">
    <div class="chart"><h3>Luck, in points</h3><p class="s">Compared with what an average game would have given each player. Green is good luck.</p><div class="bars">${luck}</div>
      <div class="scroll"><table><tr><th>Player</th><th class="n">Dice, in wool</th><th class="n">Hidden beanies</th><th class="n">Free cards</th><th class="n">In points</th></tr>${luckWhy}</table></div>
      <p class="s">Dice: the wool that grew where your sheep were, against an average roll. Hidden beanies: drawn against what's normal for the cards you drew. Free cards: sixes against the usual one in six. A wool counts as ¼ point and a card as 0,3.</p></div>
    <div class="chart"><h3>The dice</h3><p class="s">All ${total} dice of the game. The dashed line is what's normal.</p><div class="bars">${dice}</div>
      <h3 style="margin-top:18px">Where the wool came from</h3><div class="lg">${SRC.map(([, l, c]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div><div class="bars">${income}</div></div>
  </div></section>
  <div class="w g2">
    <div class="st"><h3>Robbed</h3><div class="scroll"><table><tr><th>Player</th><th class="n">Times</th><th class="n">Wool to raids</th><th class="n">Wool to cards</th><th class="n">Hats</th><th class="n">Raids made</th><th class="n">Shields</th></tr>${robbed}</table></div></div>
    <div class="st"><h3>Golden beanies</h3><ul>${golds || '<li>None this game.</li>'}</ul></div>
  </div>
  ${you ? `<section class="band"><div class="w"><h2>Where the bot would have played differently</h2>${you}</div></section>` : ''}
  <div class="w"><h3>What each player did</h3><div class="scroll"><table><tr><th>Player</th>${A.map(([, l]) => `<th class="n">${l}</th>`).join('')}<th class="n">Cards played</th><th class="n">Trades</th><th class="n">Cards drawn</th></tr>${acts}</table></div></div>`;
}

boot();
