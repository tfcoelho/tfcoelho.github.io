import { createHash, randomBytes } from 'node:crypto';
import { CATEGORIES, CATALOG, FOOD_TYPES, PEOPLE } from '../catalog.js';

export { CATEGORIES, CATALOG, FOOD_TYPES, PEOPLE };
export const DB_URL = 'https://pda-2627-default-rtdb.europe-west1.firebasedatabase.app';

export const normalizeName = value => typeof value === 'string'
  ? value.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-PT')
  : '';

const tokenHash = token => createHash('sha256').update(token).digest('hex');
const cleanText = (value, max = 40) => typeof value === 'string'
  ? value.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, max)
  : '';
const idOk = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{6,80}$/.test(value);

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const read = async (db, path) => (await db.ref(path).once('value')).val() || {};

function legacyPeople(festa) {
  return Object.entries(festa || {})
    .map(([id, person]) => ({ id, name: cleanText(person?.name), items: Object.values(person?.items || {}).map(item => cleanText(item)).filter(Boolean) }))
    .filter(person => person.name && person.name !== '(apagado)');
}

function legacyCategory(name) {
  if (/jogo|cartas|\buno\b|monop[oó]l/i.test(name)) return 'Jogos';
  return /petisco|entrada|prato|comida|sobremesa|bolo|doce|salad|quiche|tarte|pao|pão|queijo|fruta|rissol|croquete/i.test(name)
    ? 'Comida'
    : 'Coisas';
}

const legacyId = (personId, name) => `legacy_${createHash('sha256').update(`${personId}:${normalizeName(name)}`).digest('hex').slice(0, 24)}`;

// Muda (ou tira, com name vazio) uma coisa da lista antiga, a pedido de quem a leva ou de quem gere.
async function changeLegacy(db, person, id, manage, name) {
  const festa = await read(db, 'festa');
  const owner = legacyPeople(festa).find(entry => entry.items.some(item => legacyId(entry.id, item) === id));
  if (!owner) throw new HttpError(404, 'Essa coisa já não está na lista.');
  const own = person.face !== undefined ? owner.id === `f${person.face}` : normalizeName(owner.name) === normalizeName(person.name);
  const extra = (await read(db, 'organizacao/items'))[id];
  const others = othersOf(extra);
  if (!name && !own && others.includes(person.id)) {
    await transaction(db, `organizacao/items/${id}`, current => {
      if (!current?.others) return current;
      const { [person.id]: gone, ...rest } = current.others;
      return { ...current, others: rest };
    });
    return;
  }
  if (!own && !manage) throw new HttpError(403, 'Só quem leva esta coisa a pode retirar.');
  const oldName = owner.items.find(item => legacyId(owner.id, item) === id);
  await transaction(db, `festa/${owner.id}/items`, current => current && Object.values(current)
    .map(item => legacyId(owner.id, cleanText(item)) === id ? name : item).filter(Boolean));
  if (!others.length) return;
  // Quem também levava continua a levar: com o nome novo, ou já sem a pessoa que saiu.
  if (name) await db.ref(`organizacao/items/${legacyId(owner.id, name)}`).set({ others: extra.others });
  else {
    await db.ref(`organizacao/items/${randomBytes(16).toString('hex')}`).set(withoutPerson({
      name: oldName, category: legacyCategory(oldName), createdBy: others[0], others: extra.others
    }, ''));
  }
  await db.ref(`organizacao/items/${id}`).set(null);
}

// Quem mais leva uma coisa, além de claimedBy: { idDaPessoa: true }.
const othersOf = item => Object.keys(item?.others || {}).filter(id => id !== item?.claimedBy);
// Sai uma pessoa; se era a principal, a seguinte fica no lugar dela.
function withoutPerson(item, id) {
  const [claimedBy = '', ...rest] = [item.claimedBy, ...othersOf(item)].filter(other => other && other !== id);
  const { others, ...plain } = item;
  return { ...plain, claimedBy, ...(rest.length && { others: Object.fromEntries(rest.map(other => [other, true])) }) };
}

export function makeBoard(organization, festa) {
  const participants = organization?.participants || {};
  const storedItems = organization?.items || {};
  const names = Object.fromEntries(Object.entries(participants).map(([id, person]) => [id, cleanText(person?.name) || 'Convidado']));
  const cards = [];
  const owners = (item, main) => [main, ...othersOf(item).map(id => ({ id, name: names[id] }))].filter(owner => owner?.name);
  const stored = item => owners(item, item?.claimedBy && { id: item.claimedBy, name: names[item.claimedBy] });
  const usedNames = new Set();

  for (const person of legacyPeople(festa)) {
    const face = /^f(\d+)$/.exec(person.id)?.[1];
    const claimedIdentity = Object.entries(participants).find(([, profile]) => face
      ? String(profile?.face) === face
      : profile?.face === undefined && profile?.normalizedName === normalizeName(person.name));
    for (const name of person.items) {
      const normalized = normalizeName(name);
      if (usedNames.has(normalized)) continue;
      usedNames.add(normalized);
      const id = legacyId(person.id, name);
      cards.push({
        id,
        name,
        category: legacyCategory(name),
        ownerId: claimedIdentity?.[0] || '',
        ownerName: claimedIdentity ? names[claimedIdentity[0]] : person.name,
        owners: owners(storedItems[id] && { ...storedItems[id], claimedBy: claimedIdentity?.[0] }, claimedIdentity
          ? { id: claimedIdentity[0], name: names[claimedIdentity[0]] }
          : { id: '', name: person.name }),
        legacy: true
      });
    }
  }

  for (const item of CATALOG) {
    const saved = storedItems[item.id] || {};
    if (!usedNames.has(normalizeName(item.name))) cards.push({
      ...item,
      ownerId: saved.claimedBy || '',
      ownerName: names[saved.claimedBy] || '',
      owners: stored(saved)
    });
    usedNames.add(normalizeName(item.name));
  }

  for (const [id, item] of Object.entries(storedItems)) {
    if (CATALOG.some(entry => entry.id === id)) continue;
    const name = cleanText(item?.name);
    if (!name || !CATEGORIES.includes(item.category)) continue;
    cards.push({
      id,
      name,
      category: item.category,
      ...(FOOD_TYPES.includes(item.foodType) && { foodType: item.foodType }),
      ...(item.suggestion === true && { suggestion: true }),
      ownerId: item.claimedBy || '',
      ownerName: names[item.claimedBy] || '',
      owners: stored(item),
      creatorId: item.createdBy || '',
      fixed: !!item.fixed
    });
  }

  return { cards, participants: names };
}

// Nomes que pertencem a um boneco: quem escreve o nome à mão não entra por eles.
const isFaceName = async (db, name) => {
  const wanted = normalizeName(name);
  if (PEOPLE.some(person => normalizeName(person.name) === wanted)) return true;
  const people = legacyPeople(await read(db, 'festa'));
  return people.some(person => person.id.startsWith('f') && normalizeName(person.name) === wanted);
};

async function identify(db, req) {
  const token = req.get?.('authorization')?.replace(/^Bearer\s+/i, '') || '';
  if (token.length < 40) throw new HttpError(401, 'Entra com o teu nome para continuar.');
  const id = await read(db, `organizacao/tokens/${tokenHash(token)}`);
  if (typeof id !== 'string' || !id) throw new HttpError(401, 'A sessão expirou. Entra novamente.');
  const person = await read(db, `organizacao/participants/${id}`);
  if (!person?.name) throw new HttpError(401, 'A sessão expirou. Entra novamente.');
  return { id, name: person.name, token, ...(person.face !== undefined && { face: Number(person.face) }) };
}

const bodyOf = req => req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
const transaction = (db, path, update) => db.ref(path).transaction(update, undefined, false);

async function register(db, { name, face }) {
  const normalized = normalizeName(name);
  if (face === undefined && await isFaceName(db, name)) {
    throw new HttpError(409, 'Já há alguém registado com esse nome. Escolhe outro.');
  }
  const newId = randomBytes(16).toString('hex');
  const token = randomBytes(32).toString('base64url');
  let id = newId;
  const result = await transaction(db, 'organizacao', current => {
    const organization = current || {};
    const people = organization.participants || {};
    // O site nunca se lembra de quem és: o mesmo boneco ou o mesmo nome é a mesma pessoa, com o que já levava.
    const existing = Object.keys(people).find(key => face !== undefined
      ? String(people[key]?.face) === String(face)
      : people[key]?.face === undefined && people[key]?.normalizedName === normalized);
    id = existing || newId;
    if (existing && face === undefined) name = people[existing].name || name;
    if (Object.entries(people).some(([key, person]) => key !== id && person?.normalizedName === normalized)) return;
    return {
      ...organization,
      participants: { ...people, [id]: { name, normalizedName: normalized, ...(face !== undefined && { face }) } },
      tokens: { ...(organization.tokens || {}), [tokenHash(token)]: id }
    };
  });
  if (!result.committed) throw new HttpError(409, 'Já há alguém registado com esse nome. Escolhe outro.');
  return { id, token, name, ...(face !== undefined && { face }) };
}

function validateName(value) {
  const name = cleanText(value, 40);
  if ([...name].length < 1 || !normalizeName(name)) throw new HttpError(400, 'Escreve o teu nome.');
  return name;
}

function requireItemName(value) {
  const name = cleanText(value, 40);
  if ([...name].length < 2) throw new HttpError(400, 'Escreve o nome da coisa.');
  return name;
}

async function rename(db, person, name) {
  const normalizedName = normalizeName(name);
  if (person.face === undefined && await isFaceName(db, name)) throw new HttpError(409, 'Já há alguém registado com esse nome. Escolhe outro.');
  const result = await transaction(db, 'organizacao/participants', current => {
    if (!current?.[person.id]) return;
    if (Object.entries(current).some(([id, other]) => id !== person.id && other?.normalizedName === normalizedName)) return;
    return { ...current, [person.id]: { ...current[person.id], name, normalizedName } };
  });
  if (!result.committed) throw new HttpError(409, 'Já há alguém registado com esse nome. Escolhe outro.');
  return { id: person.id, name };
}

export function makeHandler({ db }) {
  return async (req, res) => {
    const origin = req.get?.('origin') || '';
    const allowedOrigins = new Set([
      'https://tfcoelho.com', 'https://www.tfcoelho.com',
      'http://localhost:8000', 'http://127.0.0.1:8000',
      'http://localhost:4173', 'http://127.0.0.1:4173'
    ]);
    if (origin && !allowedOrigins.has(origin)) return res.status(403).json({ error: 'Origem não autorizada.' });
    if (origin) res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.status(204).send('');

    const route = (req.path || '/').replace(/\/+$/, '') || '/';
    try {
      if (req.method === 'GET' && route === '/board') {
        const [organization, festa] = await Promise.all([read(db, 'organizacao'), read(db, 'festa')]);
        return res.json(makeBoard(organization, festa));
      }
      if (req.method === 'POST' && route === '/register') {
        const request = bodyOf(req);
        if (request.face !== undefined) {
          const selected = PEOPLE.find(person => person.face === Number(request.face));
          if (!selected) throw new HttpError(400, 'Escolhe um boneco válido.');
          return res.status(201).json(await register(db, { name: selected.name, face: selected.face }));
        }
        const name = validateName(request.name);
        return res.status(201).json(await register(db, { name }));
      }
      if (req.method === 'GET' && route === '/me') {
        const person = await identify(db, req);
        return res.json({ id: person.id, name: person.name, ...(person.face !== undefined && { face: person.face }) });
      }

      const person = await identify(db, req);
      // Cinco toques no 2027: não há palavra-passe, é uma festa entre amigos.
      const manage = bodyOf(req).manage === true;
      if (req.method === 'POST' && route === '/profile') {
        return res.json(await rename(db, person, validateName(bodyOf(req).name)));
      }
      if (req.method === 'POST' && route === '/items') {
        const { name, category, foodType, suggestion } = bodyOf(req);
        const itemName = requireItemName(name);
        if (!CATEGORIES.includes(category)) throw new HttpError(400, 'Escolhe uma categoria válida.');
        if (category === 'Comida' && !FOOD_TYPES.includes(foodType)) throw new HttpError(400, 'Escolhe um tipo de comida válido.');
        if (suggestion === true && person.face !== 11) throw new HttpError(403, 'Só a Boa pode adicionar sugestões sem responsável.');
        const id = randomBytes(16).toString('hex');
        const item = {
          name: itemName,
          category,
          ...(category === 'Comida' && { foodType }),
          ...(suggestion === true && { suggestion: true }),
          createdBy: person.id,
          claimedBy: suggestion === true ? '' : person.id
        };
        const result = await transaction(db, 'organizacao/items', current => {
          const items = current || {};
          if (Object.values(items).some(saved => normalizeName(saved?.name) === normalizeName(itemName))
            || CATALOG.some(fixed => normalizeName(fixed.name) === normalizeName(itemName))) return;
          return { ...items, [id]: item };
        });
        if (!result.committed) throw new HttpError(409, 'Já existe uma coisa com esse nome.');
        return res.status(201).json({ id, ...item, ownerName: suggestion === true ? '' : person.name });
      }

      const claim = route.match(/^\/claim\/([a-zA-Z0-9_-]{6,80})$/);
      if (req.method === 'POST' && claim) {
        const id = claim[1];
        const fixed = CATALOG.find(item => item.id === id);
        const result = await transaction(db, `organizacao/items/${id}`, current => {
          const item = current || (fixed ? { name: fixed.name, category: fixed.category, fixed: true } : null);
          if (!item || !CATEGORIES.includes(item.category) || (item.claimedBy && item.claimedBy !== person.id)) return;
          return { ...item, claimedBy: person.id };
        });
        if (!result.committed) throw new HttpError(409, 'Alguém já escolheu esta coisa.');
        return res.json({ ok: true });
      }

      const join = route.match(/^\/join\/([a-zA-Z0-9_-]{6,80})$/);
      if (req.method === 'POST' && join) {
        const id = join[1];
        const card = makeBoard(await read(db, 'organizacao'), await read(db, 'festa')).cards.find(entry => entry.id === id);
        if (!card?.ownerName) throw new HttpError(404, 'Essa coisa já não está na lista.');
        if (card.owners.some(owner => owner.id === person.id)) return res.json({ ok: true });
        await transaction(db, `organizacao/items/${id}`, current => ({
          ...current, others: { ...current?.others, [person.id]: true }
        }));
        return res.json({ ok: true });
      }

      const release = route.match(/^\/release\/([a-zA-Z0-9_-]{6,80})$/);
      if (req.method === 'POST' && release) {
        if (release[1].startsWith('legacy_')) {
          await changeLegacy(db, person, release[1], manage, '');
          return res.json({ ok: true });
        }
        const result = await transaction(db, `organizacao/items/${release[1]}`, current => {
          if (!current || !current.claimedBy) return;
          const mine = current.claimedBy === person.id || othersOf(current).includes(person.id);
          if (!mine && !manage) return;
          return withoutPerson(current, mine ? person.id : current.claimedBy);
        });
        if (!result.committed) throw new HttpError(403, 'Só quem leva esta coisa a pode retirar.');
        return res.json({ ok: true });
      }

      const renamed = route.match(/^\/rename\/([a-zA-Z0-9_-]{6,80})$/);
      if (req.method === 'POST' && renamed) {
        if (!manage) throw new HttpError(403, 'Só quem gere a lista pode mudar nomes.');
        const id = renamed[1];
        const itemName = requireItemName(bodyOf(req).name);
        const board = makeBoard(await read(db, 'organizacao'), await read(db, 'festa'));
        if (board.cards.some(card => card.id !== id && normalizeName(card.name) === normalizeName(itemName))) {
          throw new HttpError(409, 'Já existe uma coisa com esse nome.');
        }
        if (id.startsWith('legacy_')) {
          await changeLegacy(db, person, id, manage, itemName);
          return res.json({ ok: true });
        }
        const result = await transaction(db, `organizacao/items/${id}`, current => {
          if (!current || current.fixed) return;
          return { ...current, name: itemName };
        });
        if (!result.committed) throw new HttpError(404, 'Essa coisa já não está na lista.');
        return res.json({ ok: true });
      }

      const remove = route.match(/^\/items\/([a-zA-Z0-9_-]{6,80})$/);
      if (req.method === 'DELETE' && remove) {
        const result = await transaction(db, `organizacao/items/${remove[1]}`, current => {
          if (!current || current.fixed || (!manage && current.createdBy !== person.id)) return;
          return null;
        });
        if (!result.committed) throw new HttpError(403, 'Só quem juntou esta coisa a pode apagar.');
        return res.json({ ok: true });
      }
      throw new HttpError(404, 'Pedido não encontrado.');
    } catch (error) {
      if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
      console.error('Erro na API da festa:', error);
      return res.status(500).json({ error: 'Não foi possível guardar. Tenta novamente.' });
    }
  };
}
