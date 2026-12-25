import { HEAD, foto, queixo, ransom } from './comum.js';
import { CATALOG, FOOD_TYPES, PEOPLE, foodType } from './catalog.js?v=4';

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
const state = { cards: [], me: null, busy: false, deleting: '', manage: false };
const fixedCards = CATALOG.map(item => ({ ...item, ownerName: '' }));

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
  return !!card.ownerName || !!card.ownerId;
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

function owner(name) {
  const box = el('div', 'quem');
  const face = faceOf(name);
  if (face) box.append(head(face));
  box.append(el('span', 'etiqueta', name));
  return box;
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

const isMine = card => !!state.me && card.ownerId === state.me.id;

function cardNode(card) {
  const mine = isMine(card);
  const row = el('article', `coisa${mine ? ' meu' : ''}`);
  const text = el('div');
  text.append(el('h4', '', card.name));

  const actions = el('div', 'accoes');
  if (chosen(card) && (mine || state.manage)) {
    actions.append(actionButton(card, mine ? 'Já não levo' : 'Já não leva', 'simples', doAction(card, send('POST', '/release'))));
  }
  if (state.manage && !card.fixed) actions.append(actionButton(card, 'Mudar', 'simples', () => renameCard(card)));
  if (!card.fixed && !card.legacy && (state.manage || (state.me && card.creatorId === state.me.id))) {
    const sure = state.deleting === card.id;
    actions.append(actionButton(card, sure ? 'Apagar mesmo' : 'Apagar', 'simples perigo', sure
      ? doAction(card, send('DELETE', '/items'))
      : () => askDelete(card)));
  }
  if (actions.childElementCount) text.append(actions);
  row.append(text, chosen(card)
    ? owner(card.ownerName)
    : actionButton(card, 'Eu levo', 'preto', doAction(card, send('POST', '/claim'))));
  return row;
}

const plurals = { sobremesa: 'sobremesas', petisco: 'petiscos', entrada: 'entradas', prato: 'pratos', 'outra comida': 'outras comidas' };
function foodSummary() {
  const counts = new Map();
  for (const card of state.cards) {
    if (card.category !== 'Comida' || !chosen(card)) continue;
    const type = FOOD_TYPES.includes(card.foodType) ? card.foodType : foodType(card.name);
    counts.set(type, (counts.get(type) || 0) + 1);
  }
  const parts = [...counts].map(([type, count]) => `${count} ${count === 1 ? type : plurals[type]}`);
  return parts.length ? `Já temos ${new Intl.ListFormat('pt-PT').format(parts)}.` : 'Ainda não há comida garantida.';
}

let drawn = '';
function render() {
  const now = JSON.stringify([state.cards, state.me?.id, state.busy, state.deleting, state.manage]);
  if (now === drawn) return; /* a lista é lida de poucos em poucos segundos: só se redesenha quando muda */
  drawn = now;
  const focused = document.activeElement?.getAttribute?.('aria-label');
  for (const [category, container] of [['Comida', $('#food-cards')], ['Coisas', $('#things-cards')]]) {
    container.replaceChildren(...state.cards.filter(card => card.category === category).map(cardNode));
  }
  if (focused && document.activeElement === document.body) {
    [...document.querySelectorAll('.coisa button')].find(button => button.getAttribute('aria-label') === focused)?.focus({ preventScroll: true });
  }
  $('#food-summary').textContent = foodSummary();
  $('#gerir').hidden = !state.manage;
  $('#hello').hidden = !state.me;
  if (state.me) {
    const mine = state.cards.filter(isMine).map(card => card.name);
    $('#hello-name').textContent = `Olá, ${state.me.name}!`;
    $('#hello-items').textContent = mine.length ? `Levas: ${mine.join(', ')}.` : 'Ainda não disseste o que levas.';
    if (!$('#hello-face').childElementCount && state.me.face) $('#hello-face').append(head(state.me.face));
  }
  $('#add-button').disabled = !state.me || state.busy;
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

/* ---------- juntar uma coisa ---------- */
const form = $('#item-form');
function formError(message = '') {
  $('#item-error').textContent = message;
  $('#item-error').hidden = !message;
}
const updateFood = () => { $('#food-subcategory').hidden = form.elements.category.value !== 'Comida'; };
$('#add-button').addEventListener('click', () => {
  form.reset();
  updateFood();
  formError();
  $('#suggestion-option').hidden = state.me?.face !== 11;
  $('#item-dialog').showModal();
});
$('#cancel-item').addEventListener('click', () => $('#item-dialog').close());
form.addEventListener('change', updateFood);
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!state.me) return;
  const category = form.elements.category.value;
  $('#save-item').disabled = true;
  formError();
  try {
    await request('/items', {
      method: 'POST',
      body: {
        name: $('#item-name').value.trim().replace(/\s+/g, ' '),
        category,
        ...(category === 'Comida' && { foodType: form.elements.foodType.value }),
        ...($('#suggestion-input').checked && { suggestion: true })
      },
      token: state.me.token
    });
    $('#item-dialog').close();
    await refresh();
    status();
  } catch (error) {
    formError(apiError(error, 'Não foi possível juntar esta coisa.'));
  } finally {
    $('#save-item').disabled = false;
  }
});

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
    const side = ((i % 8) + 8) % 8 / 4 - 1, x = width / 2 + i * step, y = 9 + (1 - side * side) * 13;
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
