import { CATALOG, FOOD_TYPES, PEOPLE, foodType } from './catalog.js?v=4';

const LOCAL_API = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).has('emulator');
const API = LOCAL_API
  ? `http://${location.hostname}:5001/pda-2627/europe-west1/festa`
  : 'https://europe-west1-pda-2627.cloudfunctions.net/festa';
const SESSION = 'pa2027-organizer-v1';
const $ = selector => document.querySelector(selector);
if (LOCAL_API) {
  $('#brand').search = '?emulator';
  $('#back-link').search = '?emulator';
}
const state = { cards: [], me: null, error: '', busy: false, deleting: '' };
const fixedCards = CATALOG.map(item => ({ ...item, ownerName: '' }));

function apiError(error, fallback) {
  if (error instanceof TypeError || error?.name === 'AbortError') {
    return 'Não foi possível ligar à API da festa. Confirma que foi publicada no Firebase e tenta novamente.';
  }
  return error?.message || fallback;
}

function localSession(value) {
  try {
    if (value) localStorage.setItem(SESSION, JSON.stringify(value));
    else localStorage.removeItem(SESSION);
  } catch {
    throw new Error('Este navegador não permite guardar a sessão. Ativa o armazenamento e tenta novamente.');
  }
}

function savedSession() {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION));
    return value && typeof value.token === 'string' && typeof value.name === 'string' ? value : null;
  } catch {
    return null;
  }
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

function actionButton(label, className, action, disabled = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.className = className;
  button.disabled = disabled || state.busy;
  button.addEventListener('click', action);
  return button;
}

function doAction(card, action) {
  return async () => {
    if (!state.me || state.busy) return;
    state.busy = true;
    render();
    try {
      await action(card, state.me);
      state.deleting = '';
      await refresh();
      status();
    } catch (error) {
      status(error.message || 'Não foi possível guardar. Tenta novamente.', true);
    } finally {
      state.busy = false;
      render();
    }
  };
}

function cardNode(card) {
  const mine = !!state.me && card.ownerId === state.me.id;
  const locked = !!card.legacy;
  const article = document.createElement('article');
  const suggestion = !!card.suggestion && !chosen(card);
  const createdByMe = !!state.me && card.creatorId === state.me.id;
  article.className = `paper-card${mine ? ' meu' : ''}${chosen(card) ? ' escolhido' : ''}${locked ? ' antigo' : ''}`;
  article.dataset.category = card.category;

  const heading = document.createElement('h4');
  heading.textContent = card.name;
  article.append(heading);

  const detail = document.createElement('p');
  detail.className = 'card-state';
  detail.textContent = chosen(card)
    ? `${mine ? 'Tu levas' : card.ownerName || 'Já escolhido'}${locked ? ' · já constava na lista' : ''}`
    : suggestion ? 'Sugestão · ainda ninguém' : 'Ainda ninguém';
  article.append(detail);

  const actions = document.createElement('div');
  actions.className = 'card-actions';
  if (!chosen(card) && !locked) {
    actions.append(actionButton(
      'Eu levo',
      'paper-button primario',
      doAction(card, item => request(`/claim/${encodeURIComponent(item.id)}`, { method: 'POST', body: {}, token: state.me.token }))
    ));
  } else if (mine && !locked) {
    actions.append(actionButton(
      'Já não levo',
      'paper-button',
      doAction(card, item => request(`/release/${encodeURIComponent(item.id)}`, { method: 'POST', body: {}, token: state.me.token }))
    ));
  }
  if (createdByMe) {
    const confirmDelete = state.deleting === card.id;
    const remove = confirmDelete
      ? doAction(card, item => request(`/items/${encodeURIComponent(item.id)}`, { method: 'DELETE', token: state.me.token }))
      : () => {
          state.deleting = card.id;
          window.setTimeout(() => {
            if (state.deleting === card.id) {
              state.deleting = '';
              render();
            }
          }, 5000);
          render();
        };
    actions.append(actionButton(
      confirmDelete ? 'Apagar mesmo' : 'Apagar',
      'paper-button apagar',
      remove
    ));
  }
  article.append(actions);
  return article;
}

function render() {
  const groups = [
    ['Comida', $('#food-cards')],
    ['Coisas', $('#things-cards')]
  ];
  $('#food-cards').replaceChildren();
  $('#things-cards').replaceChildren();
  const foodCounts = new Map();
  for (const card of state.cards) {
    if (card.category !== 'Comida' || !chosen(card)) continue;
    const type = FOOD_TYPES.includes(card.foodType) ? card.foodType : foodType(card.name);
    foodCounts.set(type, (foodCounts.get(type) || 0) + 1);
  }
  const foodSummary = $('#food-summary');
  const plurals = { sobremesa: 'sobremesas', petisco: 'petiscos', entrada: 'entradas', prato: 'pratos', 'outra comida': 'outras comidas' };
  const countedFood = [...foodCounts].map(([type, count]) => `${count} ${count === 1 ? type : plurals[type]}`);
  foodSummary.textContent = countedFood.length
    ? `Já temos ${countedFood.join(' · ')}`
    : 'Ainda não há comida garantida.';
  for (const [category, container] of groups) {
    const cards = state.cards.filter(item => item.category === category);
    if (!cards.length) {
      const empty = document.createElement('p');
      empty.className = 'sem-cartoes';
      empty.textContent = 'Ainda não há coisas nesta categoria.';
      container.append(empty);
    } else {
      container.append(...cards.map(cardNode));
    }
  }
  $('#hello').hidden = !state.me;
  if (state.me) {
    $('#hello-name').textContent = `Olá, ${state.me.name}`;
  }
  $('#rename-button').hidden = !state.me;
  $('#add-button').disabled = !state.me || state.busy;
}

async function refresh() {
  const board = await request('/board');
  state.cards = board.cards;
  state.error = '';
  render();
  return board;
}

function showNameDialog({ rename = false } = {}) {
  const dialog = $('#name-dialog');
  const form = $('#name-form');
  const input = $('#name-input');
  $('#name-title').textContent = rename ? 'Mudar nome' : 'Como te chamas?';
  $('#name-submit').textContent = rename ? 'Guardar' : 'Entrar';
  $('#name-error').hidden = true;
  input.value = rename ? state.me?.name || '' : '';
  dialog.dataset.rename = String(rename);
  if (!dialog.open) dialog.showModal();
  input.focus();
}

function showPersonDialog() {
  const dialog = $('#people-dialog');
  const choices = $('#people-choices');
  choices.replaceChildren(...PEOPLE.map(person => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'person-choice';
    button.setAttribute('aria-label', `Sou ${person.name}`);
    const image = document.createElement('img');
    image.src = person.image;
    image.alt = '';
    const label = document.createElement('span');
    label.textContent = person.name;
    button.append(image, label);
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
    const session = await request('/register', { method: 'POST', body: { face } });
    localSession(session);
    state.me = session;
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

$('#other-person').addEventListener('click', () => {
  $('#people-dialog').close();
  showNameDialog();
});

$('#name-form').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('#name-input').value.trim().replace(/\s+/g, ' ');
  const error = $('#name-error');
  error.hidden = true;
  if (!name) {
    error.textContent = 'Escreve o teu nome.';
    error.hidden = false;
    return;
  }
  const rename = $('#name-dialog').dataset.rename === 'true';
  $('#name-submit').disabled = true;
  try {
    if (rename && state.me) {
      const profile = await request('/profile', { method: 'POST', body: { name }, token: state.me.token });
      state.me = { ...state.me, name: profile.name };
    } else {
      try {
        localStorage.setItem(`${SESSION}-check`, '1');
        localStorage.removeItem(`${SESSION}-check`);
      } catch {
        throw new Error('Este navegador não permite guardar a sessão. Ativa o armazenamento e tenta novamente.');
      }
      const session = await request('/register', { method: 'POST', body: { name } });
      localSession(session);
      state.me = session;
    }
    $('#name-dialog').close();
    await refresh();
    status();
  } catch (failure) {
    error.textContent = apiError(failure, 'Não foi possível entrar. Tenta novamente.');
    error.hidden = false;
    $('#name-input').focus();
  } finally {
    $('#name-submit').disabled = false;
  }
});

$('#rename-button').addEventListener('click', () => showNameDialog({ rename: true }));
function updateFoodSubcategory() {
  const isFood = $('#item-category').value === 'Comida';
  $('#food-subcategory').hidden = !isFood;
  $('#item-food-type').required = isFood;
}
$('#add-button').addEventListener('click', () => {
  $('#item-form').reset();
  updateFoodSubcategory();
  $('#suggestion-option').hidden = state.me?.face !== 11;
  $('#item-dialog').showModal();
});
$('#cancel-item').addEventListener('click', () => $('#item-dialog').close());
$('#item-category').addEventListener('change', updateFoodSubcategory);
$('#item-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!state.me) return;
  const name = $('#item-name').value.trim().replace(/\s+/g, ' ');
  const category = $('#item-category').value;
  const itemFoodType = $('#item-food-type').value;
  const suggestion = $('#suggestion-input').checked;
  if (category === 'Comida' && !FOOD_TYPES.includes(itemFoodType)) {
    status('Escolhe um tipo de comida válido.', true);
    return;
  }
  $('#save-item').disabled = true;
  try {
    await request('/items', { method: 'POST', body: { name, category, ...(category === 'Comida' && { foodType: itemFoodType }), ...(suggestion && { suggestion }) }, token: state.me.token });
    $('#item-form').reset();
    updateFoodSubcategory();
    $('#item-dialog').close();
    await refresh();
    status();
  } catch (error) {
    status(apiError(error, 'Não foi possível juntar esta coisa.'), true);
  } finally {
    $('#save-item').disabled = false;
  }
});

async function start() {
  try {
    await refresh();
  } catch {
    state.cards = fixedCards;
    render();
    status('Não foi possível atualizar a lista. Tenta novamente daqui a pouco.', true);
  }

  const session = savedSession();
  if (session) {
    try {
      const profile = await request('/me', { token: session.token });
      state.me = { ...session, name: profile.name, id: profile.id, face: profile.face };
      localSession(state.me);
      render();
    } catch {
      state.me = null;
    }
  }
  if (!state.me) showPersonDialog();
}

start();
window.setInterval(() => {
  if (!document.hidden && !state.busy) refresh().catch(() => status('Sem ligação à lista. Vou tentar novamente.', true));
}, 7000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh().catch(() => status('Sem ligação à lista. Vou tentar novamente.', true));
});
