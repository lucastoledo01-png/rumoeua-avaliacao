import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/index.js';
import { createSupabaseStore } from '../server/store.js';
import { diagnose, syncHubspot, cleanUtm } from '../server/leads.js';
import { buildHubSpotProperties } from '../server/hubspot/hubspot.js';

// Banco em memória com a mesma interface do store do Supabase.
function memoryStore() {
  const s = { kind: 'memory', sessions: new Map(), leads: [], updates: [], events: [], failInsert: false };
  s.upsertSession = async x => { s.sessions.set(x.sessionId, { ...(s.sessions.get(x.sessionId) || {}), ...x }); };
  s.insertLead = async row => { if (s.failInsert) throw new Error('db down'); const id = `l${s.leads.length + 1}`; s.leads.push({ id, ...row }); return { id, report_token: 'tok' }; };
  s.updateLead = async (id, patch) => { s.updates.push({ id, ...patch }); };
  s.completeSession = async (sessionId, leadId) => { s.sessions.set(sessionId, { ...s.sessions.get(sessionId), status: 'completo', leadId }); };
  s.logEvent = async (sessionId, event, data) => { s.events.push({ sessionId, event, data }); };
  return s;
}

let store, hubspotCalls, server, base;
before(async () => {
  store = memoryStore();
  hubspotCalls = [];
  const app = createApp({ store, hubspotToken: 'x', syncHubspot: async args => { hubspotCalls.push(args); } });
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(r => server.close(r)));
beforeEach(() => { store.leads.length = 0; store.sessions.clear(); hubspotCalls.length = 0; store.failInsert = false; });

const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });

const PROFILE_NIW = { nomeCompleto: 'Ana Souza', grauFormacao: 'Doutorado', niw_cartas: 'Sim', niw_premios: 'Sim', niw_artigos: 'Sim' };
const validLead = () => ({
  sessionId: 'sess-12345678',
  lead: { email: 'Ana@Exemplo.com', whatsapp: '+5511987654321', country: 'BR', nomeCompleto: 'Ana Souza' },
  profile: PROFILE_NIW, vistos: ['EB-2 NIW', 'H-1B'], visto: 'EB-2 NIW', utm: { utm_source: 'instagram', lixo: 'x' },
});

test('lead válido: grava sessão concluída e lead, responde com diagnóstico e chama o HubSpot 1 vez', async () => {
  const res = await post('/api/lead', validLead());
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(store.leads.length, 1);
  const lead = store.leads[0];
  assert.equal(lead.email, 'ana@exemplo.com');
  assert.equal(lead.nome, 'Ana Souza');
  assert.deepEqual(lead.utm, { utm_source: 'instagram' });
  assert.equal(store.sessions.get('sess-12345678').status, 'completo');
  await new Promise(r => setTimeout(r, 20));
  assert.equal(hubspotCalls.length, 1);
  assert.equal(hubspotCalls[0].email, 'ana@exemplo.com');
});

test('o servidor recalcula a nota: valor mandado pelo navegador não conta', async () => {
  const b = validLead();
  b.localScores = { 'EB-2 NIW': 100 };
  const body = await (await post('/api/lead', b)).json();
  assert.equal(body.diagnosis.score, diagnose(PROFILE_NIW, ['EB-2 NIW', 'H-1B']).score);
});

test('e-mail inválido → 400; telefone inválido → 400; sem lead → 400', async () => {
  const b1 = validLead(); b1.lead.email = 'ana@';
  assert.equal((await post('/api/lead', b1)).status, 400);
  const b2 = validLead(); b2.lead.whatsapp = '+55119';
  assert.equal((await post('/api/lead', b2)).status, 400);
  assert.equal((await post('/api/lead', { profile: {} })).status, 400);
  assert.equal(store.leads.length, 0);
  assert.equal(hubspotCalls.length, 0);
});

test('falha no banco → 500 e o HubSpot não é chamado', async () => {
  store.failInsert = true;
  const res = await post('/api/lead', validLead());
  assert.equal(res.status, 500);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(hubspotCalls.length, 0);
});

test('parcial: /api/session grava a sessão e nunca chama o HubSpot', async () => {
  const res = await post('/api/session', { sessionId: 'sess-abcdefgh', step: 'path_select', nomeCompleto: 'Ana', profile: { a: 1 }, vistos: [], utm: {} });
  assert.equal(res.status, 200);
  assert.equal(store.sessions.get('sess-abcdefgh').step, 'path_select');
  assert.equal(hubspotCalls.length, 0);
  assert.equal((await post('/api/session', { sessionId: 'x', profile: {} })).status, 400);
});

test('JSON quebrado → 400 em JSON', async () => {
  const res = await post('/api/lead', '{nope');
  assert.equal(res.status, 400);
  assert.equal((await res.json()).ok, false);
});

test('diagnose: tira nota negativa, escolhe a maior, sem candidato vira sem perfil', () => {
  const d = diagnose(PROFILE_NIW, ['EB-2 NIW', 'H-1B', 'E-2']);
  assert.ok(!d.vistos.includes('E-2'), 'E-2 sem tratado é incompatível');
  assert.equal(d.visto, d.vistos.reduce((a, b) => (d.notas[b] > d.notas[a] ? b : a)));
  assert.equal(diagnose({}, []).semPerfil, true);
  assert.equal(diagnose({}, ['Visto inventado']).semPerfil, true);
});

test('cleanUtm: só chaves conhecidas, strings aparadas', () => {
  assert.deepEqual(cleanUtm({ utm_source: ' ig ', x: 'y', utm_medium: 3 }), { utm_source: 'ig' });
});

test('store do Supabase: upsert de sessão com merge e insert de lead com retorno', async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, ...opts });
    const body = url.includes('/leads') && opts.method === 'POST' ? JSON.stringify([{ id: 'u1', report_token: 't' }]) : '';
    return new Response(body, { status: 201 });
  };
  const st = createSupabaseStore({ url: 'https://x.supabase.co/', key: 'k', fetchImpl });
  await st.upsertSession({ sessionId: 's1', step: 'a', nome: 'Ana', profile: {}, answers: {}, utm: {} });
  assert.match(calls[0].url, /\/rest\/v1\/sessions\?on_conflict=id$/);
  assert.match(calls[0].headers.Prefer, /merge-duplicates/);
  assert.ok(!('status' in JSON.parse(calls[0].body)), 'parcial não mexe no status');
  assert.deepEqual(await st.insertLead({ email: 'a@b.co' }), { id: 'u1', report_token: 't' });
  await assert.rejects(createSupabaseStore({ url: 'https://x', key: 'k', fetchImpl: async () => new Response('no', { status: 500 }) }).logEvent('s', 'e'));
});

test('HubSpot: propriedades do VisaMatch, status completed, sem campo vazio', () => {
  const props = buildHubSpotProperties('Ana Souza', 'ana@exemplo.com', '+5511987654321', 'EB-2 NIW', 75, PROFILE_NIW, { utm_source: 'instagram' }, 'completed');
  assert.equal(props.firstname, 'Ana');
  assert.equal(props.lastname, 'Souza');
  assert.equal(props.visafit_response_type, 'completed');
  assert.equal(props.visamatch_response_type, undefined);
  assert.equal(props.visamatch_score, 75);
  assert.equal(props.utm_source, 'instagram');
  assert.ok(Object.values(props).every(v => v !== '' && v !== undefined));
});

test('syncHubspot: envia completed, grava id e nota; erro vira hubspot_status=erro', async () => {
  const st = memoryStore();
  const realFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url), m = opts.method || 'GET';
    seen.push({ url: u, method: m, body: opts.body });
    if (u.includes('/contacts/search')) return new Response(JSON.stringify({ results: [] }), { status: 200 });
    if (u.includes('/crm/v3/objects/contacts/') && m === 'GET') return new Response('{}', { status: 404 });
    if (u.includes('/crm/v3/objects/contacts')) return new Response(JSON.stringify({ id: '999' }), { status: 201 });
    if (u.includes('/notes')) return new Response('{}', { status: 201 });
    return new Response('?', { status: 500 });
  };
  try {
    const diag = diagnose(PROFILE_NIW, ['EB-2 NIW']);
    await syncHubspot({ token: 't', store: st, leadId: 'l1', nome: 'Ana Souza', email: 'ana@exemplo.com', whatsapp: '+5511987654321', diag, profile: PROFILE_NIW, utm: {} });
    const upd = st.updates.at(-1);
    assert.equal(upd.hubspot_status, 'enviado', JSON.stringify({ upd, seen: seen.map(s => s.method + ' ' + s.url) }));
    assert.equal(upd.hubspot_contact_id, '999');
    const sent = seen.find(c => c.method !== 'GET' && c.url.includes('/crm/v3/objects/contacts') && !c.url.includes('search'));
    assert.equal(JSON.parse(sent.body).properties.visafit_response_type, 'completed');
    assert.ok(seen.some(c => c.url.includes('/notes')));
    globalThis.fetch = async () => new Response('boom', { status: 500 });
    await syncHubspot({ token: 't', store: st, leadId: 'l2', nome: 'B', email: 'b@exemplo.com', whatsapp: '+5511987654321', diag, profile: {}, utm: {} });
    assert.equal(st.updates.at(-1).hubspot_status, 'erro');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('sem token do HubSpot: lead marcado como ignorado, nenhuma chamada', async () => {
  const st = memoryStore();
  await syncHubspot({ token: '', store: st, leadId: 'l1', diag: diagnose({}, []), profile: {}, utm: {} });
  assert.equal(st.updates[0].hubspot_status, 'ignorado');
});
