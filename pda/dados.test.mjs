/* node --test pda/dados.test.mjs */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { lista, makeCards } from './dados.js';

const base = 'http://localhost:5033', db = lista(base), who = face => ({ id: `f${face}` });
const card = async name => (await db.cards()).find(entry => entry.name === name);
const owners = async name => (await card(name))?.owners.map(owner => owner.name).join();
let server;
before(async () => {
  server = spawn(process.execPath, [new URL('lista-teste.mjs', import.meta.url).pathname], { env: { ...process.env, PORT: 5033 } });
  await new Promise(done => server.stdout.once('data', done));
});
after(() => server.kill());

test('o que já está na base de dados continua lá', () => {
  const cards = makeCards({ f9: { items: ['Jogos de tabuleiro', 'Projetor'], name: 'Megui' }, x1a: { name: '(apagado)', items: ['Nada'] } });
  const find = name => cards.find(entry => entry.name === name);
  assert.equal(find('Jogos de tabuleiro').category, 'Jogos');
  assert.equal(find('Projetor').fixed, true);
  assert.equal(find('Projetor').owners[0].name, 'Megui');
  assert.equal(find('Nada'), undefined);
  assert.equal(makeCards(null).length, 5);
});
test('as entradas antigas são petiscos', async () => {
  const [paes] = makeCards({ f9: { items: ['Pão recheado #e'], name: 'Megui' }, f11: { items: ['Pão recheado #t'], name: 'Boa' } }).filter(entry => !entry.fixed);
  assert.equal(paes.foodType, 'petisco');
  assert.equal(paes.owners.length, 2);
  await db.add(who(17), { name: 'Pataniscas', category: 'Comida', foodType: 'petisco' });
  assert.ok((await (await fetch(`${base}/festa/f17.json`)).json()).items.includes('Pataniscas #t'));
  await db.leave('f17', await card('Pataniscas'));
});
test('adicionar guarda o tipo e não repete', async () => {
  await db.add(who(15), { name: '  Queijo   da serra ', category: 'Comida', foodType: 'petisco' });
  assert.equal((await card('Queijo da serra')).foodType, 'petisco');
  await assert.rejects(db.add(who(5), { name: 'queijo da SERRA', category: 'Comida', foodType: 'prato' }), /Já existe/);
  await assert.rejects(db.add(who(5), { name: 'x', category: 'Coisas' }), /Escreve/);
  await db.add(who(15), { name: 'a'.repeat(60), category: 'Comida', foodType: 'outra comida' });
  assert.ok(await card('a'.repeat(37)));
});
test('várias pessoas levam o mesmo; quem sai não tira os outros', async () => {
  await db.join(who(13), await card('Salada'));
  await db.join(who(13), await card('Salada'));
  assert.equal(await owners('Salada'), 'Megui,Bea');
  await db.leave('f9', await card('Salada'));
  assert.equal(await owners('Salada'), 'Bea');
  await db.leave('f13', await card('Salada'));
  assert.equal(await card('Salada'), undefined);
});
test('as coisas da casa ficam sem ninguém', async () => {
  await db.join(who(17), await card('Luzes'));
  assert.equal(await owners('Luzes'), 'Tio');
  await db.leave('f17', await card('Luzes'));
  assert.equal(await owners('Luzes'), '');
});
test('uma sugestão fica na lista mesmo sem dono', async () => {
  await db.add(who(11), { name: 'Copos', category: 'Coisas', suggestion: true });
  assert.equal(await owners('Copos'), '');
  await db.join(who(4), await card('Copos'));
  assert.equal(await owners('Copos'), 'Adri');
  await db.leave('f4', await card('Copos'));
  assert.equal((await card('Copos')).suggestion, true);
  await db.remove(await card('Copos'));
  assert.equal(await card('Copos'), undefined);
});
test('o que vem com o site também se muda e se apaga', async () => {
  await db.join(who(5), await card('Projetor'));
  await db.rename(await card('Projetor'), 'Projetor e tela');
  assert.equal(await card('Projetor'), undefined);
  assert.equal(await owners('Projetor e tela'), 'Bá');
  await db.leave('f5', await card('Projetor e tela'));
  assert.equal(await owners('Projetor e tela'), '');
  await db.remove(await card('Projetor e tela'));
  assert.equal(await card('Projetor e tela'), undefined);
  await db.join(who(5), await card('Cadeiras extra'));
  await db.remove(await card('Cadeiras extra'));
  assert.equal(await card('Cadeiras extra'), undefined);
  assert.equal((await db.cards()).some(entry => entry.name.includes('#')), false);
  await db.add(who(11), { name: 'Cadeiras extra', category: 'Coisas', suggestion: true });
  assert.equal(await owners('Cadeiras extra'), '');
});
test('mudar o nome muda para todos', async () => {
  await db.join(who(5), await card('Bolo'));
  await assert.rejects(db.rename(await card('Bolo'), 'Coluna'), /Já existe/);
  await db.rename(await card('Bolo'), 'Bolo-rei');
  assert.equal(await owners('Bolo-rei'), 'Adri,Bá');
  assert.equal(await card('Bolo'), undefined);
});
test('dois telemóveis da mesma pessoa ao mesmo tempo não perdem nada', async () => {
  await Promise.all(['Um dois', 'Tres', 'Quatro'].map(name => db.add(who(19), { name, category: 'Coisas' })));
  for (const name of ['Um dois', 'Tres', 'Quatro']) assert.equal(await owners(name), 'Andreia');
});
