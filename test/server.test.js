import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/index.js';
import { saveLead } from '../server/leadStore.js';

const calls = [];
let failNext = false;
let server;
let base;

before(async () => {
  const app = createApp({
    saveLead: async lead => {
      if (failNext) { failNext = false; throw new Error('disk full'); }
      calls.push(lead);
    },
  });
  await new Promise(resolve => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise(resolve => server.close(resolve)));

const validLead = () => ({
  lead: { nome: 'Ana', email: 'ana@exemplo.com', whatsapp: '+5511987654321' },
  answers: [{ id: 'nome', value: 'Ana' }],
  profile: {}, results: [], top: null, badges: [], utm: {}, meta: { version: 1 },
});

const post = body => fetch(`${base}/api/lead`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('lead válido → 200 e saveLead chamado 1 vez', async () => {
  const res = await post(validLead());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].lead.email, 'ana@exemplo.com');
  assert.ok(calls[0].receivedAt);
});

test('lead com WhatsApp US válido → 200', async () => {
  const body = validLead();
  body.lead.whatsapp = '+14155550123';
  assert.equal((await post(body)).status, 200);
});

test('e-mail inválido → 400', async () => {
  const body = validLead();
  body.lead.email = 'ana@';
  const res = await post(body);
  assert.equal(res.status, 400);
  assert.equal((await res.json()).ok, false);
});

test('telefone inválido → 400', async () => {
  const body = validLead();
  body.lead.whatsapp = '+5511887654321';
  assert.equal((await post(body)).status, 400);
});

test('body sem lead ou JSON quebrado → 400', async () => {
  assert.equal((await post({})).status, 400);
  const res = await post('{nope');
  assert.equal(res.status, 400);
  assert.equal((await res.json()).ok, false);
});

test('falha ao salvar → 500', async () => {
  failNext = true;
  const res = await post(validLead());
  assert.equal(res.status, 500);
  assert.equal((await res.json()).ok, false);
});

test('GET /health → 200', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
});

test('saveLead grava uma linha JSON no LEADS_FILE e cria a pasta', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rumoeua-'));
  const file = join(dir, 'sub', 'leads.jsonl');
  const prev = process.env.LEADS_FILE;
  process.env.LEADS_FILE = file;
  try {
    await saveLead({ a: 1 });
    await saveLead({ a: 2 });
    const lines = (await readFile(file, 'utf8')).trim().split('\n').map(l => JSON.parse(l));
    assert.deepEqual(lines, [{ a: 1 }, { a: 2 }]);
  } finally {
    if (prev === undefined) delete process.env.LEADS_FILE; else process.env.LEADS_FILE = prev;
    await rm(dir, { recursive: true, force: true });
  }
});

test('imagens ficam em cache por 1 dia; JS e CSS sempre revalidam', async () => {
  const img = await fetch(`${base}/assets/logo.svg`);
  assert.equal(img.status, 200);
  assert.match(img.headers.get('cache-control') ?? '', /max-age=86400/);
  const js = await fetch(`${base}/js/app.js`);
  assert.equal(js.status, 200);
  assert.doesNotMatch(js.headers.get('cache-control') ?? '', /max-age=86400/);
});
