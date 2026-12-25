/* Base de dados de teste, em memória, com as mesmas regras da verdadeira. node lista-teste.mjs, e depois http://localhost:8000/?emulator */
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

const festa = {
  f4: { name: 'Adri', items: ['Bolo'] }, f5: { name: 'Bá', items: ['Húmus e pão'] }, f7: { name: 'Patrão', items: ['Coluna', 'Jogos'] },
  f9: { name: 'Megui', items: ['Salada'] }, f13: { name: 'Bea', items: ['Sobremesa'] }, f11: { name: 'Boa', items: ['Gelo'] }
};
const text = value => typeof value === 'string' && value.length <= 40;
const valid = (id, value) => id.length < 15 && /^(f[0-9]+|x[0-9a-f]+)$/.test(id) && value && text(value.name) && value.name.length > 0
  && Object.keys(value).every(key => ['name', 'items'].includes(key)) && Object.entries(value.items || {}).every(([key, item]) => key.length < 3 && text(item));
const tagOf = value => value === undefined ? 'null_etag' : createHash('sha1').update(JSON.stringify(value)).digest('base64');

const port = Number(process.env.PORT) || 5001;
createServer(async (request, response) => {
  const reply = (status, value, tag) => response.writeHead(status, {
    'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT, OPTIONS',
    'access-control-allow-headers': 'if-match, x-firebase-etag', 'access-control-expose-headers': 'ETag', ...(tag && { etag: tag })
  }).end(JSON.stringify(value ?? null));
  if (request.method === 'OPTIONS') return reply(200);
  const [, id] = new URL(request.url, 'http://localhost').pathname.match(/^\/festa(?:\/(\w+))?\.json$/) || [, null];
  if (id === null) return reply(404);
  if (request.method === 'GET') return id ? reply(200, festa[id], request.headers['x-firebase-etag'] && tagOf(festa[id])) : reply(200, festa);
  let body = '';
  for await (const chunk of request) body += chunk;
  const value = JSON.parse(body || 'null'), match = request.headers['if-match'];
  if (request.method !== 'PUT' || !id || !valid(id, value)) return reply(401, { error: 'Permission denied' });
  if (match && match !== tagOf(festa[id])) return reply(412, festa[id], tagOf(festa[id]));
  if (value.items && !Object.keys(value.items).length) delete value.items; /* o Firebase não guarda listas vazias */
  festa[id] = value;
  reply(200, value);
}).listen(port, () => console.log(`Base de dados de teste em http://localhost:${port}`));
