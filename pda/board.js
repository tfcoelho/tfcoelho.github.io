import { HEAD, foto, queixo, ransom } from './comum.js';
import { CATALOG, FOOD_TYPES, PEOPLE } from './catalog.js?v=8';
import { MAX_NAME, lista } from './dados.js?v=3';

const LOCAL_API = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).has('emulator');
/* ?emulator em localhost usa a base de dados de teste (lista-teste.mjs); tudo o resto usa a verdadeira. O endereço é público: são as regras que limitam o que se escreve */
const db = lista(LOCAL_API
  ? `http://${location.hostname}:5001`
  : 'https://pda-2627-default-rtdb.europe-west1.firebasedatabase.app');
const SESSION = 'pa2027-eu';
const $ = selector => document.querySelector(selector);
if (LOCAL_API) {
  $('#back-link').search = $('#ti').search = '?emulator';
}
const state = { cards: [], me: null, busy: false, deleting: '', manage: false };
const fixedCards = CATALOG.map(item => ({ ...item, owners: [] }));

function apiError(error, fallback) {
  if (error instanceof TypeError || error?.name === 'AbortError') {
    return 'Sem ligação à lista. Tenta outra vez.';
  }
  return error?.message || fallback;
}

/* Quem és fica guardado neste navegador: a visita seguinte entra logo na lista. Na página inicial escolhe-se outra vez. */
function chosenIdentity(value) {
  try {
    if (value) localStorage.setItem(SESSION, JSON.stringify(value));
    const saved = JSON.parse(localStorage.getItem(SESSION));
    return saved?.face ? saved : null;
  } catch {
    return null;
  }
}

function enter(identity) {
  const person = PEOPLE.find(({ face }) => face === Number(identity.face));
  if (!person) throw new Error('Escolhe quem és.');
  state.me = { ...person, id: `f${person.face}` };
  chosenIdentity({ face: person.face });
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
  const box = el(me ? 'button' : 'span', 'pessoa');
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
  /* o que só eu levo desaparece da lista; o que é da casa ou foi sugerido fica para os outros */
  const gone = !card.fixed && !card.suggestion && card.owners.length === 1;
  if (gone && !confirm(`Tirar “${card.name}” da lista?`)) return;
  doAction(card, item => db.leave(state.me.id, item))();
}

/* quem leva; ao lado (ou sozinha, se ainda é de ninguém), a minha cara pequena e meio transparente: um toque e levo */
function people(card) {
  const box = el('div', 'quem');
  /* eu fico sempre no fim, no sítio onde estava a cara transparente */
  const last = person => person.id === state.me?.id;
  box.append(...[...card.owners].sort((a, b) => last(a) - last(b)).map(person => slot(card, person)));
  if (state.me?.face && !isMine(card)) {
    const ghost = el('button', 'pessoa talvez');
    ghost.type = 'button';
    ghost.disabled = state.busy;
    ghost.setAttribute('aria-label', `${chosen(card) ? 'Também' : 'Eu'} levo: ${card.name}`);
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
    await Promise.all([db.join(state.me, card), new Promise(done => setTimeout(done, 480))]);
    state.cards = await db.cards();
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
  const name = (prompt('Mudar para:', card.name) || '').trim();
  if (name && name !== card.name) doAction(card, item => db.rename(item, name))();
}

const isMine = card => !!state.me && !!card.owners?.some(owner => owner.id === state.me.id);

function cardNode(card) {
  const mine = isMine(card);
  const row = el('article', `coisa${mine ? ' meu' : ''}`);
  const text = el('div');
  text.append(el('h4', '', card.name));
  if (card.category === 'Comida') text.append(el('p', 'tipo', capital(typeOf(card))));

  const actions = el('div', 'accoes');
  const mySuggestion = card.suggestion && state.me?.face === 11 && !chosen(card);
  const stays = card.fixed || card.suggestion || card.owners.length > 1;
  if (state.manage && chosen(card) && !mine && stays) actions.append(actionButton(card, 'Já não leva', 'simples', doAction(card, item => db.leave(item.owners[0].id, item))));
  if (state.manage) actions.append(actionButton(card, 'Mudar', 'simples', () => renameCard(card)));
  if (state.manage || mySuggestion) {
    const sure = state.deleting === card.id;
    actions.append(actionButton(card, sure ? 'Apagar mesmo' : 'Apagar', 'simples perigo', sure
      ? doAction(card, db.remove)
      : () => askDelete(card)));
  }
  if (actions.childElementCount) text.append(actions);
  row.append(people(card), text);
  return row;
}

const plurals = { prato: 'pratos', entrada: 'entradas', petisco: 'petiscos', sobremesa: 'sobremesas' };
const typeOf = card => card.foodType;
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
  $('#food-summary').textContent = foodSummary();
  $('#gerir').hidden = !state.manage;
  $('#hello').hidden = !state.me;
  if (state.me) {
    const mine = state.cards.filter(isMine).map(card => card.name);
    $('#hello-name').textContent = `Olá, ${state.me.name}!`;
    $('#hello-items').textContent = mine.length ? `Levas: ${mine.join(', ')}.` : '';
    if (!$('#hello-face').childElementCount && state.me.face) $('#hello-face').append(head(state.me.face));
  }
  for (const button of addButtons) {
    button.disabled = !state.me || state.busy;
    button.querySelector('.verbo').textContent = state.manage ? 'Sugerir' : 'Adicionar';
  }
}

async function refresh() {
  state.cards = await db.cards();
  render();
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
    enter({ face });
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
$('#item-name').maxLength = MAX_NAME;
const questions = { prato: 'Que prato levas?', entrada: 'Que entrada levas?', petisco: 'Que petisco levas?', sobremesa: 'Que sobremesa levas?', 'outra comida': 'Que comida levas?', Jogos: 'Que jogo levas?', Coisas: 'Que coisa levas?' };
let adding = {};
function formError(message = '') {
  $('#item-error').textContent = message;
  $('#item-error').hidden = !message;
}
function askType() {
  adding = { category: 'Comida' };
  $('#item-title').textContent = state.manage ? 'O que sugeres?' : 'O que levas?';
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
  /* a gerir, o que se junta é uma sugestão: fica na lista sem ninguém, para alguém levar */
  $('#item-title').textContent = questions[item.foodType || item.category].replace('levas', state.manage ? 'sugeres' : 'levas');
  $('#save-item').textContent = state.manage ? 'Sugerir' : 'Adicionar';
  $('#kinds').hidden = true;
  form.hidden = false;
  $('#suggestion-option').hidden = state.manage || state.me?.face !== 11;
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
    await db.add(state.me, { ...adding, name: $('#item-name').value, suggestion: state.manage || $('#suggestion-input').checked });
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
/* cinco toques na minha cara, no Olá, ligam e desligam a gestão da lista */
let taps = [];
function setManage(on) {
  state.manage = on;
  state.deleting = '';
  render();
  if (on) window.scrollTo(0, 0);
}
$('#hello-face').addEventListener('click', event => {
  taps = [...taps.filter(time => event.timeStamp - time < 3000), event.timeStamp];
  if (taps.length < 5) return;
  taps = [];
  setManage(!state.manage);
});
/* com o "Quem és tu?" aberto por cima, o 2027 e a Página inicial continuam a funcionar */
$('#people-dialog').addEventListener('click', event => {
  const inside = box => event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
  if (event.target !== event.currentTarget || inside(event.currentTarget.getBoundingClientRect())) return;
  const link = [$('#ti'), $('#back-link')].find(item => inside(item.getBoundingClientRect()));
  if (link) location.href = link.href;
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
    enter(identity);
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
