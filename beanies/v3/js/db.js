// Beanies v3: finished games go to the site's Firebase database, through its REST address.
// The database rules only let anyone add a new game, never change or delete one.
const LIVE = 'https://pda-2627-default-rtdb.europe-west1.firebasedatabase.app';
const local = new URLSearchParams(location.search).get('db'); // for tests on this computer only
const BASE = local && /^http:\/\/localhost:\d+$/.test(local) ? local : LIVE;
const PATH = `${BASE}/beanies/v3/games`, KEY = 'beanies-v3-unsaved';

const queue = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const keep = (q) => { try { localStorage.setItem(KEY, JSON.stringify(q)); } catch { /* private mode: nothing to keep */ } };

async function post(rec) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(`${PATH}.json`, { method: 'POST', body: JSON.stringify(rec), signal: ctrl.signal }).catch(() => { throw new Error('no connection to the database'); });
    if (!r.ok) throw new Error(r.status === 401 ? 'the database doesn\'t accept Beanies games yet' : `the database said ${r.status}`);
    return (await r.json()).name;
  } finally { clearTimeout(t); }
}

// Saves a game, and any earlier ones that couldn't be saved. Returns the new game's id, or throws.
export async function saveGame(rec) {
  keep([...queue().filter((x) => x.key !== rec.key), rec]);
  return flush(rec.key);
}
async function flush(want) {
  let id = null;
  for (const r of queue()) { const got = await post(r); keep(queue().filter((x) => x.key !== r.key)); if (r.key === want) id = got; }
  return id;
}
export const unsaved = () => queue().length;
export const retry = () => flush(null).catch(() => null);

export async function loadGames() {
  const r = await fetch(`${PATH}.json`, { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status === 401 ? 'The database doesn\'t share Beanies games yet.' : `The database said ${r.status}.`);
  const all = (await r.json()) || {};
  return Object.entries(all).map(([id, g]) => {
    try { return { id, ...g, names: JSON.parse(g.names), sum: JSON.parse(g.sum) }; } catch { return null; }
  }).filter((g) => g && g.sum && g.sum.players).sort((a, b) => a.at - b.at);
}
