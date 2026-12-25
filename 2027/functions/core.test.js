import assert from 'node:assert/strict';
import { test } from 'node:test';
import { foodType } from '../catalog.js';
import { makeHandler, normalizeName } from './core.js';

class MemoryDb {
  data = { festa: { f4: { name: 'Adri', items: ['Bolo'] } }, organizacao: {} };
  ref(path) {
    const parts = path.split('/');
    const get = () => parts.reduce((value, key) => value?.[key], this.data) ?? null;
    const set = value => {
      let parent = this.data;
      for (const key of parts.slice(0, -1)) parent = parent[key] ||= {};
      if (value === null) delete parent[parts.at(-1)];
      else parent[parts.at(-1)] = structuredClone(value);
    };
    return {
      once: async () => ({ val: get }),
      set: async value => set(value),
      transaction: async update => {
        const before = get();
        const after = update(structuredClone(before));
        if (after === undefined) return { committed: false };
        set(after);
        return { committed: true, snapshot: { val: () => after } };
      }
    };
  }
}

function client(handler) {
  const headers = {};
  return {
    headers,
    request: async (method, path, body, token) => {
      const response = {
        statusCode: 200, headers: {},
        status(code) { this.statusCode = code; return this; },
        set(key, value) { this.headers[key] = value; return this; },
        json(value) { this.data = value; return this; },
        send(value) { this.data = value; return this; }
      };
      await handler({
        method, path, body,
        get(key) { return key.toLowerCase() === 'authorization' && token ? `Bearer ${token}` : ''; }
      }, response);
      return response;
    }
  };
}

test('name comparison ignores accents, case, and repeated spaces', () => {
  assert.equal(normalizeName('  JoÃO   da   Sílva '), 'joao da silva');
});

test('food names are grouped into useful planning types', () => {
  assert.equal(foodType('Bolo'), 'sobremesa');
  assert.equal(foodType('Húmus e pão'), 'entrada');
  assert.equal(foodType('Petiscos variados'), 'petisco');
  assert.equal(foodType('Salada'), 'prato');
  assert.equal(foodType('Comida especial'), 'outra comida');
});

test('legacy records remain intact and visible; old names cannot be registered twice', async () => {
  const db = new MemoryDb();
  const handler = makeHandler({ db });
  const result = await client(handler).request('GET', '/board');
  assert.equal(result.data.cards.find(item => item.name === 'Bolo')?.ownerName, 'Adri');
  assert.deepEqual(db.data.festa.f4.items, ['Bolo']);
  const duplicate = await client(handler).request('POST', '/register', { name: 'ÁDRI' });
  assert.equal(duplicate.statusCode, 409);
  assert.match(duplicate.data.error, /Já há alguém registado/);
});

test('the same typed name, ignoring accents and case, re-enters as the same person', async () => {
  const handler = makeHandler({ db: new MemoryDb() });
  const api = client(handler);
  const first = await api.request('POST', '/register', { name: 'José' });
  const second = await api.request('POST', '/register', { name: 'JOSE' });
  assert.equal(first.statusCode, 201);
  assert.ok(first.data.token);
  assert.equal(second.statusCode, 201);
  assert.equal(second.data.id, first.data.id);
  assert.equal((await api.request('GET', '/me', null, first.data.token)).data.name, 'José');
});

test('a selected paper-cutout identity retains its matching legacy commitments', async () => {
  const db = new MemoryDb();
  const handler = makeHandler({ db });
  const api = client(handler);
  const first = await api.request('POST', '/register', { face: 4 });
  const again = await api.request('POST', '/register', { face: 4 });
  const board = await api.request('GET', '/board');
  const legacyCard = board.data.cards.find(item => item.name === 'Bolo');
  assert.equal(first.data.name, 'Adri');
  assert.equal(first.data.face, 4);
  assert.equal(again.statusCode, 201);
  assert.equal(again.data.id, first.data.id);
  assert.equal(legacyCard.ownerId, first.data.id);
  assert.equal(legacyCard.ownerName, 'Adri');
  assert.deepEqual(db.data.festa.f4.items, ['Bolo']);
});

test('custom items are claimed immediately; only their creator can delete them', async () => {
  const handler = makeHandler({ db: new MemoryDb() });
  const api = client(handler);
  const owner = (await api.request('POST', '/register', { name: 'Rita' })).data;
  const other = (await api.request('POST', '/register', { name: 'Mário' })).data;
  const created = await api.request('POST', '/items', { name: 'Quiche', category: 'Comida', foodType: 'prato' }, owner.token);
  assert.equal(created.statusCode, 201);
  assert.equal(created.data.claimedBy, owner.id);
  assert.equal((await api.request('DELETE', `/items/${created.data.id}`, null, other.token)).statusCode, 403);
  assert.equal((await api.request('DELETE', `/items/${created.data.id}`, null, owner.token)).statusCode, 200);
});

test('custom food items require and retain a valid subcategory', async () => {
  const db = new MemoryDb();
  const handler = makeHandler({ db });
  const api = client(handler);
  const owner = (await api.request('POST', '/register', { name: 'Rita' })).data;
  const invalid = await api.request('POST', '/items', { name: 'Tarte', category: 'Comida', foodType: 'festa' }, owner.token);
  assert.equal(invalid.statusCode, 400);
  const created = await api.request('POST', '/items', { name: 'Tarte', category: 'Comida', foodType: 'entrada' }, owner.token);
  assert.equal(created.statusCode, 201);
  assert.equal(created.data.foodType, 'entrada');
  const board = await api.request('GET', '/board', null, owner.token);
  assert.equal(board.data.cards.find(item => item.name === 'Tarte')?.foodType, 'entrada');
});

test('only Boa can add an unassigned suggestion; others add items as their own', async () => {
  const db = new MemoryDb();
  const handler = makeHandler({ db });
  const api = client(handler);
  const boa = (await api.request('POST', '/register', { face: 11 })).data;
  const other = (await api.request('POST', '/register', { name: 'Rita' })).data;

  const denied = await api.request('POST', '/items', {
    name: 'Jogos de tabuleiro', category: 'Coisas', suggestion: true
  }, other.token);
  assert.equal(denied.statusCode, 403);

  const suggestion = await api.request('POST', '/items', {
    name: 'Jogos de tabuleiro', category: 'Coisas', suggestion: true
  }, boa.token);
  assert.equal(suggestion.statusCode, 201);
  assert.equal(suggestion.data.claimedBy, '');
  assert.equal(suggestion.data.ownerName, '');
  assert.equal(suggestion.data.suggestion, true);
  const board = await api.request('GET', '/board', null, boa.token);
  assert.equal(board.data.cards.find(item => item.id === suggestion.data.id)?.suggestion, true);

  const claimed = await api.request('POST', `/claim/${suggestion.data.id}`, {}, other.token);
  assert.equal(claimed.statusCode, 200);

  const addition = await api.request('POST', '/items', { name: 'Bolo', category: 'Comida', foodType: 'sobremesa' }, other.token);
  assert.equal(addition.statusCode, 201);
  assert.equal(addition.data.claimedBy, other.id);
  assert.equal(addition.data.ownerName, 'Rita');
});

test('built-in items can be claimed and released only by their owner', async () => {
  const handler = makeHandler({ db: new MemoryDb() });
  const api = client(handler);
  const owner = (await api.request('POST', '/register', { name: 'Ana' })).data;
  const other = (await api.request('POST', '/register', { name: 'Inês' })).data;
  assert.equal((await api.request('POST', '/claim/coisas-coluna', {}, owner.token)).statusCode, 200);
  assert.equal((await api.request('POST', '/claim/coisas-coluna', {}, other.token)).statusCode, 409);
  assert.equal((await api.request('POST', '/release/coisas-coluna', {}, other.token)).statusCode, 403);
  assert.equal((await api.request('POST', '/release/coisas-coluna', {}, owner.token)).statusCode, 200);
});

test('renaming enforces uniqueness and invalid categories are rejected', async () => {
  const handler = makeHandler({ db: new MemoryDb() });
  const api = client(handler);
  const one = (await api.request('POST', '/register', { name: 'Luís' })).data;
  const two = (await api.request('POST', '/register', { name: 'Marta' })).data;
  assert.equal((await api.request('POST', '/profile', { name: 'LUIS' }, two.token)).statusCode, 409);
  assert.equal((await api.request('POST', '/items', { name: 'Extensão', category: 'Outra' }, one.token)).statusCode, 400);
});

test('a paper-cutout person can rename, go back, and re-enter without losing items', async () => {
  const api = client(makeHandler({ db: new MemoryDb() }));
  const first = (await api.request('POST', '/register', { face: 4 })).data;
  await api.request('POST', '/claim/coisas-coluna', {}, first.token);
  assert.equal((await api.request('POST', '/profile', { name: 'Adri 2' }, first.token)).statusCode, 200);
  assert.equal((await api.request('POST', '/profile', { name: 'Adri' }, first.token)).statusCode, 200);
  await api.request('POST', '/profile', { name: 'Adri 2' }, first.token);
  const again = (await api.request('POST', '/register', { face: 4 })).data;
  const board = (await api.request('GET', '/board')).data;
  assert.equal(again.id, first.id);
  assert.equal(board.participants[first.id], 'Adri');
  assert.equal(Object.keys(board.participants).length, 1);
  assert.equal(board.cards.find(item => item.id === 'coisas-coluna').ownerId, first.id);
  assert.equal((await api.request('GET', '/me', null, first.token)).statusCode, 200);
  const other = (await api.request('POST', '/register', { name: 'Rita' })).data;
  assert.equal((await api.request('POST', '/profile', { name: 'Adri' }, other.token)).statusCode, 409);
});

test('a typed guest from the old list keeps their items; typed names cannot take a paper-cutout person', async () => {
  const db = new MemoryDb();
  db.data.festa.x1 = { name: 'Zé', items: ['Vinho'] };
  const api = client(makeHandler({ db }));
  const guest = await api.request('POST', '/register', { name: 'ze' });
  assert.equal(guest.statusCode, 201);
  const board = (await api.request('GET', '/board')).data;
  assert.equal(board.cards.find(item => item.name === 'Vinho').ownerId, guest.data.id);
  assert.equal((await api.request('POST', '/register', { name: 'Boa' })).statusCode, 409);
});

test('managing the list can release, rename and delete what others added; without it that is refused', async () => {
  const db = new MemoryDb();
  const api = client(makeHandler({ db }));
  const ana = (await api.request('POST', '/register', { name: 'Ana' })).data;
  const rui = (await api.request('POST', '/register', { name: 'Rui' })).data;
  const item = (await api.request('POST', '/items', { name: 'Quiche', category: 'Comida', foodType: 'prato' }, ana.token)).data;
  const cards = async () => (await api.request('GET', '/board')).data.cards;
  assert.equal((await api.request('POST', `/release/${item.id}`, {}, rui.token)).statusCode, 403);
  assert.equal((await api.request('POST', `/rename/${item.id}`, { name: 'Tarte' }, rui.token)).statusCode, 403);
  assert.equal((await api.request('POST', `/rename/${item.id}`, { name: 'Bolo', manage: true }, rui.token)).statusCode, 409);
  assert.equal((await api.request('POST', `/rename/${item.id}`, { name: 'Tarte', manage: true }, rui.token)).statusCode, 200);
  assert.equal((await api.request('POST', `/release/${item.id}`, { manage: true }, rui.token)).statusCode, 200);
  assert.equal((await cards()).find(card => card.id === item.id).ownerName, '');
  assert.equal((await api.request('DELETE', `/items/${item.id}`, { manage: true }, rui.token)).statusCode, 200);
  assert.equal((await cards()).some(card => card.id === item.id), false);
});

test('old-list items can be dropped by their owner or whoever manages the list', async () => {
  const db = new MemoryDb();
  db.data.festa.f4.items = ['Bolo', 'Vinho'];
  const api = client(makeHandler({ db }));
  const adri = (await api.request('POST', '/register', { face: 4 })).data;
  const bea = (await api.request('POST', '/register', { face: 13 })).data;
  const id = async name => (await api.request('GET', '/board')).data.cards.find(card => card.name === name).id;
  assert.equal((await api.request('POST', `/release/${await id('Bolo')}`, {}, bea.token)).statusCode, 403);
  assert.equal((await api.request('POST', `/release/${await id('Bolo')}`, {}, adri.token)).statusCode, 200);
  assert.deepEqual(db.data.festa.f4.items, ['Vinho']);
  assert.equal((await api.request('POST', `/rename/${await id('Vinho')}`, { name: 'Vinho verde', manage: true }, bea.token)).statusCode, 200);
  assert.deepEqual(db.data.festa.f4.items, ['Vinho verde']);
});

test('games have their own category, also for old-list items', async () => {
  const db = new MemoryDb();
  db.data.festa.f9 = { name: 'Megui', items: ['Jogos de tabuleiro', 'Projetor'] };
  const api = client(makeHandler({ db }));
  const bea = (await api.request('POST', '/register', { face: 13 })).data;
  assert.equal((await api.request('POST', '/items', { name: 'Uno', category: 'Jogos' }, bea.token)).statusCode, 201);
  const cards = (await api.request('GET', '/board')).data.cards;
  assert.deepEqual(cards.filter(card => card.category === 'Jogos').map(card => card.name).sort(), ['Jogos de tabuleiro', 'Uno']);
  assert.equal(cards.find(card => card.name === 'Projetor').category, 'Coisas');
});

test('several people can take the same thing; when one leaves the others keep it', async () => {
  const db = new MemoryDb();
  const api = client(makeHandler({ db }));
  const adri = (await api.request('POST', '/register', { face: 4 })).data;
  const bea = (await api.request('POST', '/register', { face: 13 })).data;
  const tio = (await api.request('POST', '/register', { face: 17 })).data;
  const card = async name => (await api.request('GET', '/board')).data.cards.find(entry => entry.name === name);
  const names = async name => (await card(name)).owners.map(owner => owner.name);

  const item = (await api.request('POST', '/items', { name: 'Vinho', category: 'Coisas' }, bea.token)).data;
  assert.equal((await api.request('POST', `/join/${item.id}`, {}, tio.token)).statusCode, 200);
  assert.equal((await api.request('POST', `/join/${item.id}`, {}, tio.token)).statusCode, 200);
  assert.deepEqual(await names('Vinho'), ['Bea', 'Tio']);
  assert.equal((await api.request('POST', `/release/${item.id}`, {}, adri.token)).statusCode, 403);
  assert.equal((await api.request('POST', `/release/${item.id}`, {}, bea.token)).statusCode, 200);
  assert.deepEqual(await names('Vinho'), ['Tio']);

  const legacy = await card('Bolo');
  await api.request('POST', `/join/${legacy.id}`, {}, bea.token);
  await api.request('POST', `/join/${legacy.id}`, {}, tio.token);
  assert.deepEqual(await names('Bolo'), ['Adri', 'Bea', 'Tio']);
  await api.request('POST', `/release/${legacy.id}`, {}, tio.token);
  assert.deepEqual(await names('Bolo'), ['Adri', 'Bea']);
  await api.request('POST', `/rename/${legacy.id}`, { name: 'Bolo-rei', manage: true }, tio.token);
  assert.deepEqual(await names('Bolo-rei'), ['Adri', 'Bea']);
  await api.request('POST', `/release/${(await card('Bolo-rei')).id}`, {}, adri.token);
  assert.deepEqual(await names('Bolo-rei'), ['Bea']);
  assert.equal((await api.request('POST', '/join/coisas-luzes', {}, tio.token)).statusCode, 404);
});
