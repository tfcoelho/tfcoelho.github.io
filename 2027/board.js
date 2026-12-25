import { HEAD, foto, queixo, ransom } from './comum.js';
import { CATALOG, FOOD_TYPES, PEOPLE, foodType } from './catalog.js?v=6';

const LOCAL_API = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).has('emulator');
const API = LOCAL_API
  ? `http://${location.hostname}:5001/pda-2627/europe-west1/festa`
  : 'https://europe-west1-pda-2627.cloudfunctions.net/festa';
const SESSION = 'pa2027-eu';
const $ = selector => document.querySelector(selector);
if (LOCAL_API) {
  $('#back-link').search = '?emulator';
}
const state = { cards: [], me: null, busy: false, deleting: '', manage: false, arrived: '' };
const fixedCards = CATALOG.map(item => ({ ...item, owners: [] }));

function apiError(error, fallback) {
  if (error instanceof TypeError || error?.name === 'AbortError') {
    return 'Não foi possível ligar à API da festa. Confirma que foi publicada no Firebase e tenta novamente.';
  }
  return error?.message || fallback;
}

/* Quem és vem da página inicial e só dura enquanto o separador estiver aberto: a visita seguinte começa sempre do princípio. */
function chosenIdentity(value) {
  try {
    if (value) sessionStorage.setItem(SESSION, JSON.stringify(value));
    const saved = JSON.parse(sessionStorage.getItem(SESSION));
    return saved?.face ? saved : null;
  } catch {
    return null;
  }
}

async function enter(identity) {
  state.me = await request('/register', { method: 'POST', body: identity });
  chosenIdentity(identity);
}

async function request(path, { method = 'GET', body, token } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(`${API}${path}`, {
      method,
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` })
      },
      ...(body && { body: JSON.stringify(body) })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Não foi possível guardar. Tenta novamente.');
    return result;
  } finally {
    clearTimeout(timeout);
  }
}

function status(message = '', error = false) {
  const node = $('#board-status');
  node.textContent = message;
  node.classList.toggle('erro', error);
  node.hidden = !message;
}

function chosen(card) {
  return card.owners?.length > 0;
}

const el = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};
const faceOf = name => PEOPLE.find(person => person.name === name)?.face;

/* cabeça recortada, à mesma escala em toda a página */
function head(face) {
  const box = el('span', 'cara');
  const image = el('img');
  image.src = `gente/${foto(face)}-r.webp`;
  image.alt = '';
  image.style.cssText = `--w:${HEAD[face][0]};--q:${queixo(face)}`;
  box.append(image);
  return box;
}

function slot(card, person) {
  const me = !!state.me && person.id === state.me.id;
  const box = el(me ? 'button' : 'span', `pessoa${me && state.arrived === card.id ? ' chegou' : ''}`);
  const face = faceOf(person.name);
  if (face) box.append(head(face));
  box.append(el('span', 'etiqueta', person.name));
  if (!me) return box;
  /* a minha cara tem um ×: um toque e já não levo */
  box.type = 'button';
  box.disabled = state.busy;
  box.setAttribute('aria-label', `Já não levo: ${card.name}`);
  box.append(el('span', 'menos', '×'));
  box.addEventListener('click', () => leave(card));
  return box;
}

function leave(card) {
  /* o que só eu juntei e só eu levo desaparece da lista; o resto fica para os outros */
  const gone = card.creatorId === state.me.id && !card.suggestion && card.owners.length === 1;
  if (gone && !confirm(`Tirar “${card.name}” da lista?`)) return;
  doAction(card, gone ? send('DELETE', '/items') : send('POST', '/release'))();
}

/* quem leva; ao lado, a minha cara pequena e meio transparente: um toque e também levo */
function people(card) {
  const box = el('div', 'quem');
  box.append(...card.owners.map(person => slot(card, person)));
  if (state.me?.face && !isMine(card)) {
    const ghost = el('button', 'pessoa talvez');
    ghost.type = 'button';
    ghost.disabled = state.busy;
    ghost.setAttribute('aria-label', `Também levo: ${card.name}`);
    ghost.append(head(state.me.face), el('span', 'mais', '+'));
    ghost.addEventListener('click', () => join(card, ghost));
    box.append(ghost);
  }
  box.dataset.n = Math.min(box.childElementCount, 4);
  if (box.childElementCount > 3) box.append(el('span', 'nomes', listed(card.owners.map(person => person.name))));
  return box;
}

async function join(card, ghost) {
  if (!state.me || state.busy) return;
  state.busy = true; /* sem redesenhar: a cara está a crescer */
  ghost.querySelector('.mais').replaceWith(el('span', 'etiqueta', state.me.name));
  ghost.classList.add('vai');
  try {
    await Promise.all([send('POST', '/join')(card), new Promise(done => setTimeout(done, 480))]);
    const board = await request('/board');
    state.cards = board.cards;
    status();
  } catch (error) {
    status(apiError(error, 'Não foi possível guardar. Tenta novamente.'), true);
  } finally {
    state.busy = false;
    drawn = '';
    render();
  }
}

function actionButton(card, label, className, action) {
  const button = el('button', className, label);
  button.type = 'button';
  button.disabled = state.busy || !state.me;
  button.setAttribute('aria-label', `${label}: ${card.name}`);
  button.addEventListener('click', action);
  return button;
}

function doAction(card, action) {
  return async () => {
    if (!state.me || state.busy) return;
    state.busy = true;
    render();
    try {
      await action(card);
      state.deleting = '';
      await refresh();
      status();
    } catch (error) {
      status(apiError(error, 'Não foi possível guardar. Tenta novamente.'), true);
    } finally {
      state.busy = false;
      render();
    }
  };
}

const send = (method, path, extra) => card => request(`${path}/${encodeURIComponent(card.id)}`, {
  method,
  body: { ...extra, ...(state.manage && { manage: true }) },
  token: state.me.token
});

function askDelete(card) {
  state.deleting = card.id;
  window.setTimeout(() => {
    if (state.deleting !== card.id) return;
    state.deleting = '';
    render();
  }, 5000);
  render();
}

function renameCard(card) {
  const name = (prompt('Mudar para:', card.name) || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (name && name !== card.name) doAction(card, send('POST', '/rename', { name }))();
}

const isMine = card => !!state.me && !!card.owners?.some(owner => owner.id === state.me.id);

function cardNode(card) {
  const mine = isMine(card);
  const row = el('article', `coisa${mine ? ' meu' : ''}`);
  const text = el('div');
  text.append(el('h4', '', card.name));
  if (card.category === 'Comida') text.append(el('p', 'tipo', capital(typeOf(card))));

  const actions = el('div', 'accoes');
  const created = !card.fixed && !card.legacy && !!state.me && card.creatorId === state.me.id;
  if (state.manage && chosen(card) && !mine) actions.append(actionButton(card, 'Já não leva', 'simples', doAction(card, send('POST', '/release'))));
  if (state.manage && !card.fixed) actions.append(actionButton(card, 'Mudar', 'simples', () => renameCard(card)));
  if (!card.fixed && !card.legacy && (state.manage || (created && !chosen(card)))) {
    const sure = state.deleting === card.id;
    actions.append(actionButton(card, sure ? 'Apagar mesmo' : 'Apagar', 'simples perigo', sure
      ? doAction(card, send('DELETE', '/items'))
      : () => askDelete(card)));
  }
  if (actions.childElementCount) text.append(actions);
  if (chosen(card)) row.append(people(card), text);
  else row.append(text, actionButton(card, 'Eu levo', 'preto', doAction(card, async item => {
    await send('POST', '/claim')(item);
    state.arrived = item.id;
  })));
  return row;
}

const plurals = { prato: 'pratos', entrada: 'entradas', petisco: 'petiscos', sobremesa: 'sobremesas' };
const typeOf = card => FOOD_TYPES.includes(card.foodType) ? card.foodType : foodType(card.name);
const capital = text => text[0].toUpperCase() + text.slice(1);
const listed = parts => new Intl.ListFormat('pt-PT').format(parts);
function foodSummary() {
  const has = type => state.cards.some(card => card.category === 'Comida' && chosen(card) && typeOf(card) === type);
  const missing = FOOD_TYPES.filter(type => type !== 'outra comida' && !has(type)).map(type => plurals[type]);
  return missing.length ? `Faltam ${listed(missing)}.` : '';
}
/* a comida aparece arrumada por tipo */
const cardsOf = category => {
  const cards = state.cards.filter(card => card.category === category);
  return category === 'Comida' ? cards.sort((a, b) => FOOD_TYPES.indexOf(typeOf(a)) - FOOD_TYPES.indexOf(typeOf(b))) : cards;
};

const addButtons = document.querySelectorAll('[data-add]');
let drawn = '';
function render() {
  const now = JSON.stringify([state.cards, state.me?.id, state.busy, state.deleting, state.manage]);
  if (now === drawn) return; /* a lista é lida de poucos em poucos segundos: só se redesenha quando muda */
  drawn = now;
  const focused = document.activeElement?.getAttribute?.('aria-label');
  for (const [category, container] of [['Comida', $('#food-cards')], ['Jogos', $('#games-cards')], ['Coisas', $('#things-cards')]]) {
    container.replaceChildren(...cardsOf(category).map(cardNode));
  }
  if (focused && document.activeElement === document.body) {
    [...document.querySelectorAll('.coisa button')].find(button => button.getAttribute('aria-label') === focused)?.focus({ preventScroll: true });
  }
  if (!state.busy) state.arrived = '';
  $('#food-summary').textContent = foodSummary();
  $('#gerir').hidden = !state.manage;
  $('#hello').hidden = !state.me;
  if (state.me) {
    const mine = state.cards.filter(isMine).map(card => card.name);
    $('#hello-name').textContent = `Olá, ${state.me.name}!`;
    $('#hello-items').textContent = mine.length ? `Levas: ${mine.join(', ')}.` : '';
    if (!$('#hello-face').childElementCount && state.me.face) $('#hello-face').append(head(state.me.face));
  }
  for (const button of addButtons) button.disabled = !state.me || state.busy;
}

async function refresh() {
  const board = await request('/board');
  state.cards = board.cards;
  render();
  return board;
}

function showPersonDialog() {
  const dialog = $('#people-dialog');
  const choices = $('#people-choices');
  choices.replaceChildren(...PEOPLE.map(person => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'person-choice';
    button.setAttribute('aria-label', `Sou ${person.name}`);
    button.append(head(person.face), el('span', 'etiqueta', person.name));
    button.addEventListener('click', () => registerPerson(person.face, button));
    return button;
  }));
  $('#person-error').hidden = true;
  dialog.showModal();
}

async function registerPerson(face, button) {
  if (button.disabled) return;
  button.disabled = true;
  $('#person-error').hidden = true;
  try {
    await enter({ face });
    $('#people-dialog').close();
    await refresh();
    status();
  } catch (error) {
    const message = $('#person-error');
    message.textContent = apiError(error, 'Não foi possível entrar. Tenta novamente.');
    message.hidden = false;
  } finally {
    button.disabled = false;
  }
}

/* ---------- adicionar: cada andar tem o seu botão; na comida escolhe-se primeiro o tipo ---------- */
const form = $('#item-form');
const questions = { prato: 'Que prato levas?', entrada: 'Que entrada levas?', petisco: 'Que petisco levas?', sobremesa: 'Que sobremesa levas?', 'outra comida': 'Que comida levas?', Jogos: 'Que jogo levas?', Coisas: 'Que coisa levas?' };
let adding = {};
function formError(message = '') {
  $('#item-error').textContent = message;
  $('#item-error').hidden = !message;
}
function askType() {
  adding = { category: 'Comida' };
  $('#item-title').textContent = 'O que levas?';
  $('#kinds').hidden = false;
  form.hidden = true;
  $('#cancel-item').textContent = 'Cancelar';
  if (!$('#item-dialog').open) $('#item-dialog').showModal();
  $('#item-title').focus();
}
function askName(item) {
  adding = item;
  form.reset();
  formError();
  $('#item-title').textContent = questions[item.foodType || item.category];
  $('#kinds').hidden = true;
  form.hidden = false;
  $('#suggestion-option').hidden = state.me?.face !== 11;
  $('#cancel-item').textContent = item.foodType ? 'Voltar' : 'Cancelar';
  if (!$('#item-dialog').open) $('#item-dialog').showModal();
  $('#item-name').focus();
}
$('#kinds').append(...FOOD_TYPES.map(type => {
  const button = el('button', type === 'outra comida' ? 'larga' : '', capital(type));
  button.type = 'button';
  button.addEventListener('click', () => askName({ category: 'Comida', foodType: type }));
  return button;
}));
for (const button of addButtons) {
  const category = button.dataset.add;
  button.addEventListener('click', () => category === 'Comida' ? askType() : askName({ category }));
}
$('#cancel-item').addEventListener('click', () => adding.foodType ? askType() : $('#item-dialog').close());
$('#item-dialog').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!state.me) return;
  $('#save-item').disabled = true;
  formError();
  try {
    await request('/items', {
      method: 'POST',
      body: {
        ...adding,
        name: $('#item-name').value.trim().replace(/\s+/g, ' '),
        ...($('#suggestion-input').checked && { suggestion: true })
      },
      token: state.me.token
    });
    $('#item-dialog').close();
    await refresh();
    status();
  } catch (error) {
    formError(apiError(error, 'Não foi possível adicionar.'));
  } finally {
    $('#save-item').disabled = false;
  }
});

/* ---------- música: a API pública do Spotify dá o nome e a capa de agora; se falhar, fica a que vem com o site ---------- */
fetch('https://open.spotify.com/oembed?url=https://open.spotify.com/playlist/35NBoysdtI2hMxzUn3z7yl')
  .then(response => response.json())
  .then(({ title, thumbnail_url: cover }) => {
    if (title) $('#playlist-name').textContent = title;
    if (!cover?.startsWith('https://')) return;
    const image = new Image();
    image.onload = () => { $('#playlist-cover').src = cover; };
    image.src = cover;
  })
  .catch(() => {});

/* ---------- o 2027 e as bandeirinhas, iguais aos da página inicial ---------- */
$('#ti').append(ransom('2027', 8));
/* cinco toques no 2027 ligam e desligam a gestão da lista */
let taps = [];
function setManage(on) {
  state.manage = on;
  state.deleting = '';
  render();
  if (on) window.scrollTo(0, 0);
}
$('#ti').addEventListener('click', event => {
  taps = [...taps.filter(time => event.timeStamp - time < 3000), event.timeStamp];
  if (taps.length < 5) return;
  taps = [];
  setManage(!state.manage);
});
$('#gerir-sair').addEventListener('click', () => setManage(false));

const flags = $('#bandeiras');
function hangFlags() {
  const width = flags.clientWidth, step = 50, count = Math.ceil(width / step / 2), colors = ['#ff9cc0', '#fffaf0', '#8dcbd5', '#ffe39a'];
  let shapes = '';
  for (let i = -count; i <= count; i++) {
    const side = ((i % 8) + 8) % 8 / 4 - 1, x = width / 2 + i * step, y = 5 + (1 - side * side) * 13;
    shapes += `<path fill="${colors[((i % 4) + 4) % 4]}" transform="translate(${x} ${y}) rotate(${-side * 14})" d="M-20 0H20L0 27Z"/>`;
  }
  flags.innerHTML = shapes;
}
new ResizeObserver(hangFlags).observe(flags);

async function start() {
  try {
    await refresh();
  } catch {
    state.cards = fixedCards;
    render();
    status('Não foi possível atualizar a lista. Tenta novamente daqui a pouco.', true);
  }

  const identity = chosenIdentity();
  if (!identity) return showPersonDialog();
  await tryEnter(identity);
}

async function tryEnter(identity) {
  try {
    await enter(identity);
    await refresh();
    status();
  } catch (error) {
    status(apiError(error, 'Não foi possível entrar. Vou tentar novamente.'), true);
  }
}

start();
window.setInterval(() => {
  if (document.hidden || state.busy) return;
  const identity = chosenIdentity();
  if (!state.me && identity && !document.querySelector('dialog[open]')) return void tryEnter(identity);
  refresh().catch(() => status('Sem ligação à lista. Vou tentar novamente.', true));
}, 7000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh().catch(() => status('Sem ligação à lista. Vou tentar novamente.', true));
});
