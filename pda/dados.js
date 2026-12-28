/* A lista na base de dados do site (Firebase, sem servidor). As regras só deixam gravar, por pessoa, um nome e uma lista
   de textos até 40 letras: /festa/f9 = { name: 'Megui', items: ['Salada #p', 'Projetor'] }.
   O fim (#p) diz o que é. Várias pessoas levam a mesma coisa quando têm o mesmo nome na lista. */
import { CATALOG, PEOPLE, categoryOf, foodType } from './catalog.js?v=10';

/* #e eram as entradas, que agora são petiscos: lê-se, mas já não se escreve (por isso vem depois do t) */
const KINDS = { p: ['Comida', 'prato'], t: ['Comida', 'petisco'], e: ['Comida', 'petisco'], s: ['Comida', 'sobremesa'], o: ['Comida', 'outra comida'], j: ['Jogos'], c: ['Coisas'] };
const DELETED = '(apagado)'; /* as regras não deixam remover: quem tem este nome não aparece */
const IDEAS = 'x0'; /* sugestões, que podem não ser de ninguém */
const HIDDEN = ' #x'; /* em x0, 'Coluna #x' quer dizer que a Coluna do catálogo foi apagada ou mudou de nome */
export const MAX_NAME = 37;

export const normal = name => name.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-PT');
const clean = name => name.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME).trim();
const pack = ({ name, category, foodType: type }) => `${name} #${Object.keys(KINDS).find(key => KINDS[key][0] === category && (category !== 'Comida' || KINDS[key][1] === type))}`;
function unpack(text) {
  const [, name, key] = text.match(/^(.*?)(?: #([a-z]))?$/su);
  if (key && !KINDS[key]) return { name: text, category: categoryOf(text) };
  const [category, type] = KINDS[key] || [categoryOf(name)];
  return { name, category, ...(category === 'Comida' && { foodType: type || foodType(name) }) };
}
const nameOf = id => PEOPLE.find(person => `f${person.face}` === id)?.name;
const itemsOf = record => !record || record.name === DELETED ? [] : Object.values(record.items || {}).filter(item => typeof item === 'string' && item.trim());
const same = (text, card) => normal(unpack(text).name) === normal(card.name);

/* de uma lista por pessoa para um cartão por coisa */
export function makeCards(festa) {
  const hidden = itemsOf(festa?.[IDEAS]).filter(text => text.endsWith(HIDDEN)).map(text => normal(text.slice(0, -HIDDEN.length)));
  const cards = new Map(CATALOG.filter(item => !hidden.includes(normal(item.name))).map(item => [normal(item.name), { ...item, owners: [] }]));
  const order = id => id[0] === 'f' ? +id.slice(1) : 1000;
  for (const id of Object.keys(festa || {}).sort((a, b) => order(a) - order(b))) {
    for (const text of itemsOf(festa[id])) {
      if (id === IDEAS && text.endsWith(HIDDEN)) continue;
      const item = unpack(text), key = normal(item.name);
      if (!cards.has(key)) cards.set(key, { id: `n-${key}`, ...item, owners: [] });
      const card = cards.get(key);
      if (id === IDEAS) card.suggestion = true;
      else if (!card.owners.some(owner => owner.id === id)) card.owners.push({ id, name: nameOf(id) || String(festa[id].name).slice(0, 40) });
    }
  }
  return [...cards.values()].sort((a, b) => !!b.fixed - !!a.fixed || (a.fixed ? 0 : a.name.localeCompare(b.name, 'pt-PT')));
}

export function lista(base) {
  async function call(path, options = {}) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(`${base}/${path}.json`, { cache: 'no-store', signal: controller.signal, ...options });
      if (!response.ok && response.status !== 412) throw new Error('Não foi possível guardar. Tenta outra vez.');
      return { status: response.status, tag: response.headers.get('ETag'), value: await response.json() };
    } finally {
      clearTimeout(timer);
    }
  }
  const read = async () => (await call('festa')).value;

  /* muda a lista de uma pessoa; se alguém gravou entretanto (412), volta a ler e tenta outra vez */
  async function change(id, update) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { tag, value } = await call(`festa/${id}`, { headers: { 'X-Firebase-ETag': 'true' } });
      const before = itemsOf(value), items = update(before);
      if (JSON.stringify(items) === JSON.stringify(before)) return;
      const name = id === IDEAS ? 'Sugestões' : value?.name && value.name !== DELETED ? value.name : nameOf(id);
      const { status } = await call(`festa/${id}`, { method: 'PUT', headers: tag ? { 'if-match': tag } : {}, body: JSON.stringify({ name, items }) });
      if (status !== 412) return;
    }
    throw new Error('Não foi possível guardar. Tenta outra vez.');
  }
  const without = card => items => items.filter(item => !same(item, card));
  const everyone = async (card, update) => {
    const festa = await read();
    for (const id of Object.keys(festa || {})) if (itemsOf(festa[id]).some(item => same(item, card))) await change(id, update);
  };
  const free = async (name, except) => {
    if (makeCards(await read()).some(card => normal(card.name) === normal(name) && normal(name) !== normal(except || ''))) throw new Error('Já existe uma coisa com esse nome.');
  };
  const checked = value => {
    const name = clean(value);
    if ([...name].length < 2) throw new Error('Escreve o nome da coisa.');
    return name;
  };

  return {
    cards: async () => makeCards(await read()),
    join: (me, card) => change(me.id, items => [...without(card)(items), pack(card)]),
    leave: (id, card) => change(id, without(card)),
    async remove(card) {
      if (card.fixed) await change(IDEAS, items => [...items, card.name + HIDDEN]);
      await everyone(card, without(card));
    },
    async add(me, item) {
      const name = checked(item.name);
      await free(name);
      await change(item.suggestion ? IDEAS : me.id, items => [...items, pack({ ...item, name })]);
    },
    async rename(card, value) {
      const name = checked(value);
      await free(name, card.name);
      /* o que vem com o site passa a ser uma sugestão com o nome novo */
      if (card.fixed) await change(IDEAS, items => [...items, card.name + HIDDEN, pack({ ...card, name })]);
      await everyone(card, items => items.map(item => same(item, card) ? pack({ ...card, name }) : item));
    }
  };
}
