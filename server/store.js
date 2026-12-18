// Gravação no Supabase do VisaFit pela API REST (PostgREST), com a chave secreta do
// servidor. Sem SUPABASE_URL/SUPABASE_SERVICE_KEY (rodando local sem .env), cai num
// arquivo JSONL em data/, só para desenvolvimento.
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export function createSupabaseStore({ url, key, fetchImpl = fetch }) {
  const base = url.replace(/\/+$/, '') + '/rest/v1';
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

  async function req(method, path, body, prefer) {
    const res = await fetchImpl(base + path, {
      method,
      headers: prefer ? { ...headers, Prefer: prefer } : headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`supabase ${method} ${path.split('?')[0]}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  return {
    kind: 'supabase',
    // Parcial: cria ou atualiza a sessão. Não mexe em `status`, então uma sessão já
    // concluída não volta a "parcial" se chegar uma atualização atrasada.
    async upsertSession({ sessionId, step, nome, profile, answers, utm }) {
      const row = { id: sessionId, etapa: step ?? null, nome: nome ?? null, profile: profile ?? {}, answers: answers ?? {} };
      if (utm && Object.keys(utm).length) row.utm = utm;
      await req('POST', '/sessions?on_conflict=id', row, 'resolution=merge-duplicates,return=minimal');
    },
    async insertLead(row) {
      const [lead] = await req('POST', '/leads?select=id,report_token', row, 'return=representation');
      return lead;
    },
    async updateLead(id, patch) {
      await req('PATCH', `/leads?id=eq.${encodeURIComponent(id)}`, patch, 'return=minimal');
    },
    async completeSession(sessionId, leadId, extra = {}) {
      const row = { id: sessionId, status: 'completo', lead_id: leadId, ...extra };
      await req('POST', '/sessions?on_conflict=id', row, 'resolution=merge-duplicates,return=minimal');
    },
    async logEvent(sessionId, event, data = {}) {
      await req('POST', '/events', { session_id: sessionId ?? null, event, data }, 'return=minimal');
    },
  };
}

export function createFileStore(file = process.env.LEADS_FILE ?? 'data/leads.jsonl') {
  const path = resolve(file);
  const write = async (type, payload) => {
    await mkdir(dirname(path), { recursive: true });
    await appendFile(path, JSON.stringify({ type, at: new Date().toISOString(), ...payload }) + '\n', 'utf8');
  };
  let n = 0;
  return {
    kind: 'file',
    upsertSession: s => write('session', s),
    async insertLead(row) { const id = `local-${Date.now()}-${n++}`; await write('lead', { id, ...row }); return { id, report_token: null }; },
    updateLead: (id, patch) => write('lead_update', { id, ...patch }),
    completeSession: (sessionId, leadId, extra) => write('session_complete', { sessionId, leadId, ...extra }),
    logEvent: (sessionId, event, data) => write('event', { sessionId, event, data }),
  };
}

export function createStoreFromEnv(env = process.env) {
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY) return createSupabaseStore({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY });
  return createFileStore(env.LEADS_FILE);
}
