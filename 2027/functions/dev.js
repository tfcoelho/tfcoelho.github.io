import { createServer } from 'node:http';
import { makeHandler } from './core.js';

const clone = value => value === undefined ? undefined : structuredClone(value);
const database = {
  festa: {
    f4: { name: 'Adri', items: { 0: 'Bolo' } },
    f5: { name: 'Ba', items: { 0: 'Húmus e pão' } },
    f7: { name: 'Patrão', items: { 0: 'Coluna', 1: 'Jogos' } },
    f9: { name: 'Megui', items: { 0: 'Salada' } },
    f11: { name: 'Boa', items: {} },
    f13: { name: 'Bea', items: { 0: 'Sobremesa' } },
    f15: { name: 'Teresa', items: {} },
    f17: { name: 'Tio', items: { 0: 'Gelo' } },
    f19: { name: 'Andreia', items: {} }
  },
  organizacao: {}
};

const ref = path => {
  const keys = path.split('/');
  const value = () => keys.reduce((result, key) => result?.[key], database);
  const assign = next => {
    let parent = database;
    for (const key of keys.slice(0, -1)) parent = parent[key] ||= {};
    if (next === null) delete parent[keys.at(-1)];
    else parent[keys.at(-1)] = clone(next);
  };
  return {
    once: async () => ({ val: () => clone(value()) }),
    set: async next => assign(next),
    transaction: async update => {
      const next = update(clone(value()));
      if (next === undefined) return { committed: false };
      assign(next);
      return { committed: true, snapshot: { val: () => clone(next) } };
    }
  };
};

const handler = makeHandler({ db: { ref } });
const server = createServer(async (request, response) => {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 8192) {
      response.writeHead(413, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'Pedido demasiado grande.' }));
      return;
    }
    chunks.push(chunk);
  }

  let body = {};
  if (chunks.length) {
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      response.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'Pedido inválido.' }));
      return;
    }
  }

  const url = new URL(request.url || '/', 'http://localhost');
  const fakeResponse = {
    headers: {},
    statusCode: 200,
    set(name, value) { this.headers[name.toLowerCase()] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) {
      response.writeHead(this.statusCode, { ...this.headers, 'content-type': 'application/json' });
      response.end(JSON.stringify(value));
    },
    send(value) {
      response.writeHead(this.statusCode, this.headers);
      response.end(value);
    }
  };

  await handler({
    method: request.method,
    path: url.pathname.replace(/^\/pda-2627\/europe-west1\/festa/, '') || '/',
    body,
    get(name) {
      if (name.toLowerCase() === 'authorization') return request.headers.authorization || '';
      if (name.toLowerCase() === 'origin') return request.headers.origin || '';
      return '';
    }
  }, fakeResponse);
});

const port = Number(process.env.PORT) || 5001;
server.listen(port, '0.0.0.0', () => {
  console.log(`API de teste pronta em http://localhost:${port}/pda-2627/europe-west1/festa`);
  console.log('Os dados desta API são temporários e independentes da Firebase real.');
});
