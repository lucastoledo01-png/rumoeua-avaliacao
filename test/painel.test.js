import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/index.js';
import { createFileStore } from '../server/store.js';

const SENHA = 'senha-de-teste-123';
let dir, server, base, hubspotCalls;

async function abrir(painelSenha) {
  const store = createFileStore(join(dir, `leads-${Math.random()}.jsonl`));
  hubspotCalls = [];
  const app = createApp({
    store, painelSenha, hubspotToken: 'x',
    syncHubspot: async args => { hubspotCalls.push(args); await store.updateLead(args.leadId, { hubspot_status: 'enviado' }); },
  });
  const srv = await new Promise(r => { const s = app.listen(0, () => r(s)); });
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
}

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'painel-'));
  ({ srv: server, base } = await abrir(SENHA));
});
after(async () => { await new Promise(r => server.close(r)); await rm(dir, { recursive: true, force: true }); });

const entrar = (senha, ip = '10.0.0.1') => fetch(base + '/painel/entrar', {
  method: 'POST', redirect: 'manual',
  headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': ip },
  body: new URLSearchParams({ senha }),
});
const cookieDe = res => res.headers.get('set-cookie').split(';')[0];

test('sem PAINEL_SENHA o painel fica desligado', async () => {
  const { srv, base: b } = await abrir(undefined);
  const res = await fetch(b + '/painel');
  assert.equal(res.status, 503);
  await new Promise(r => srv.close(r));
});

test('sem login: a página é a de entrar e a API responde 401', async () => {
  const pagina = await (await fetch(base + '/painel')).text();
  assert.match(pagina, /name="senha"/);
  assert.equal((await fetch(base + '/painel/api/resumo')).status, 401);
  assert.equal((await fetch(base + '/painel/api/leads')).status, 401);
});

test('senha errada volta com erro e não cria cookie; a certa cria cookie HttpOnly', async () => {
  const errada = await entrar('nada', '10.0.0.2');
  assert.equal(errada.status, 303);
  assert.match(errada.headers.get('location'), /erro=senha/);
  assert.equal(errada.headers.get('set-cookie'), null);
  const certa = await entrar(SENHA, '10.0.0.2');
  assert.equal(certa.headers.get('location'), '/painel');
  assert.match(certa.headers.get('set-cookie'), /HttpOnly/);
  assert.match(certa.headers.get('set-cookie'), /SameSite=Strict/);
});

test('cookie adulterado não entra', async () => {
  const res = await fetch(base + '/painel/api/resumo', { headers: { cookie: 'vf_painel=9999999999999.falso' } });
  assert.equal(res.status, 401);
});

test('5 senhas erradas bloqueiam o IP, até com a senha certa', async () => {
  for (let i = 0; i < 5; i++) await entrar('errada', '10.0.0.9');
  const res = await entrar(SENHA, '10.0.0.9');
  assert.match(res.headers.get('location'), /erro=bloqueado/);
  assert.equal(res.headers.get('set-cookie'), null);
  // Outro IP segue entrando.
  assert.equal((await entrar(SENHA, '10.0.0.10')).headers.get('location'), '/painel');
});

test('com login: resumo, lista, busca, detalhe, parciais e reenvio ao HubSpot', async () => {
  const cookie = cookieDe(await entrar(SENHA, '10.0.0.3'));
  const get = p => fetch(base + '/painel/api' + p, { headers: { cookie } }).then(r => r.json());
  const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  await post('/api/session', { sessionId: 'parcial-123456', step: 'pi_profissao', nomeCompleto: 'Bruno Lima', profile: { nomeCompleto: 'Bruno Lima' }, utm: { utm_source: 'instagram' } });
  await post('/api/lead', {
    sessionId: 'lead-12345678', lead: { email: 'ana@exemplo.com', whatsapp: '+5511987654321', country: 'BR', nomeCompleto: 'Ana Souza' },
    profile: { nomeCompleto: 'Ana Souza', grauFormacao: 'Doutorado' }, vistos: ['EB-2 NIW'], visto: 'EB-2 NIW',
  });

  const resumo = await get('/resumo');
  assert.equal(resumo.leads, 1);
  assert.equal(resumo.parciais, 1);
  assert.equal(resumo.conversas, 2);

  const leads = await get('/leads');
  assert.equal(leads.total, 1);
  assert.equal(leads.rows[0].nome, 'Ana Souza');
  assert.equal((await get('/leads?q=bruno')).total, 0);
  assert.equal((await get('/leads?q=ana@exe')).total, 1);

  const parciais = await get('/conversas?status=parcial');
  assert.deepEqual(parciais.rows.map(s => s.nome), ['Bruno Lima']);
  assert.equal(parciais.rows[0].etapa, 'pi_profissao');

  const { lead } = await get('/leads/' + leads.rows[0].id);
  assert.equal(lead.email, 'ana@exemplo.com');
  assert.equal(lead.profile.grauFormacao, 'Doutorado');

  // O envio automático já marcou como enviado: reenviar é recusado.
  await new Promise(r => setTimeout(r, 30));
  const dup = await fetch(`${base}/painel/api/leads/${lead.id}/hubspot`, { method: 'POST', headers: { cookie } });
  assert.equal(dup.status, 409);

  assert.equal((await fetch(base + '/painel/api/leads/nao-existe', { headers: { cookie } })).status, 404);
});

test('respostas do painel não vão para cache nem para buscadores', async () => {
  const res = await fetch(base + '/painel');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(res.headers.get('x-robots-tag'), /noindex/);
});
