// Gravação no Supabase do VisaFit pela API REST (PostgREST), com a chave secreta do
// servidor. Sem SUPABASE_URL/SUPABASE_SERVICE_KEY (rodando local sem .env), cai num
// arquivo JSONL em data/, só para desenvolvimento.
import { appendFile, mkdir, readFile } from 'node:fs/promises';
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

    // Consultas do painel (/painel). Só leitura, sempre paginadas.
    async listLeads({ limit = 50, offset = 0, q = '', hubspot = '', classificacao = '', visto = '', origem = '', ordem = '' } = {}) {
      let path = `/leads?select=${LEAD_COLS}&order=${Object.hasOwn(ORDEM_LEADS, ordem) ? ORDEM_LEADS[ordem] : ORDEM_LEADS.recentes}&limit=${lim(limit)}&offset=${off(offset)}`;
      const busca = encodeURIComponent(termo(q));
      if (busca) path += `&or=(nome.ilike.*${busca}*,email.ilike.*${busca}*,whatsapp.ilike.*${busca}*)`;
      if (HUBSPOT_STATUS.includes(hubspot)) path += `&hubspot_status=eq.${hubspot}`;
      if (CLASSIFICACOES.includes(classificacao)) path += `&classificacao=eq.${encodeURIComponent(classificacao)}`;
      if (visto === SEM) path += '&visto=is.null';
      else if (valorFiltro(visto)) path += `&visto=eq.${encodeURIComponent(valorFiltro(visto))}`;
      if (origem === SEM) path += '&utm->>utm_source=is.null';
      else if (valorFiltro(origem)) path += `&utm->>utm_source=eq.${encodeURIComponent(valorFiltro(origem))}`;
      return list(path);
    },
    async opcoesLeads() {
      return opcoes((await req('GET', '/leads?select=visto,utm&order=created_at.desc&limit=5000')) || []);
    },
    async listSessions({ limit = 50, offset = 0, status = 'parcial', q = '' } = {}) {
      let path = `/sessions?select=${SESSION_COLS}&order=updated_at.desc&limit=${lim(limit)}&offset=${off(offset)}`;
      if (status === 'parcial' || status === 'completo') path += `&status=eq.${status}`;
      const busca = encodeURIComponent(termo(q));
      if (busca) path += `&nome=ilike.*${busca}*`;
      return list(path);
    },
    async getLead(id) {
      if (!/^[0-9a-f-]{36}$/i.test(String(id))) return null;
      const rows = await req('GET', `/leads?id=eq.${encodeURIComponent(id)}&select=*`);
      return rows?.[0] ?? null;
    },
    async getSession(id) {
      const rows = await req('GET', `/sessions?id=eq.${encodeURIComponent(id)}&select=*`);
      return rows?.[0] ?? null;
    },
    // Conversas para a aba Análise: lê em páginas de 1000 (limite do PostgREST), até 20 mil.
    async sessoesParaAnalise({ desde, ate } = {}) {
      const out = [];
      for (let offset = 0; offset < 20000; offset += 1000) {
        let path = `/sessions?select=id,created_at,updated_at,etapa,status,utm,profile,answers&order=created_at.desc&limit=1000&offset=${offset}`;
        if (desde) path += `&created_at=gte.${encodeURIComponent(desde)}`;
        if (ate) path += `&created_at=lte.${encodeURIComponent(ate)}`;
        const rows = await req('GET', path);
        out.push(...(rows || []));
        if (!rows || rows.length < 1000) break;
      }
      return out;
    },
    async leadsParaAnalise({ desde, ate } = {}) {
      let path = '/leads?select=id,created_at,session_id,partner,visto,score,classificacao,utm&order=created_at.desc&limit=5000';
      if (desde) path += `&created_at=gte.${encodeURIComponent(desde)}`;
      if (ate) path += `&created_at=lte.${encodeURIComponent(ate)}`;
      return (await req('GET', path)) || [];
    },
    async resumo() {
      const desde = new Date(Date.now() - 7 * 864e5).toISOString();
      const [conversas, parciais, leads, leads7, hubspotErro] = await Promise.all([
        count('/sessions?select=id'),
        count('/sessions?select=id&status=eq.parcial'),
        count('/leads?select=id'),
        count(`/leads?select=id&created_at=gte.${desde}`),
        count('/leads?select=id&hubspot_status=eq.erro'),
      ]);
      return { conversas, parciais, leads, leads7, hubspotErro };
    },
  };

  // Lista com o total (Prefer: count=exact devolve "0-49/123" em Content-Range).
  async function list(path) {
    const res = await fetchImpl(base + path, { headers: { ...headers, Prefer: 'count=exact' } });
    if (!res.ok) throw new Error(`supabase GET ${path.split('?')[0]}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
    const total = Number((res.headers.get('content-range') || '').split('/')[1]) || 0;
    return { rows: await res.json(), total };
  }
  async function count(path) {
    const res = await fetchImpl(`${base}${path}&limit=1`, { method: 'HEAD', headers: { ...headers, Prefer: 'count=exact' } });
    if (!res.ok) throw new Error(`supabase HEAD ${path.split('?')[0]}: HTTP ${res.status}`);
    return Number((res.headers.get('content-range') || '').split('/')[1]) || 0;
  }
}

const LEAD_COLS = 'id,created_at,session_id,nome,email,whatsapp,visto,score,classificacao,partner,utm,hubspot_status,hubspot_error,hubspot_synced_at';
const SESSION_COLS = 'id,created_at,updated_at,nome,etapa,utm,status,lead_id';
const HUBSPOT_STATUS = ['pendente', 'enviado', 'erro', 'ignorado'];
// Filtros e ordem da lista de leads no painel. "__sem__" filtra quem não tem o campo.
const CLASSIFICACOES = ['Alta', 'Moderada', 'Em Desenvolvimento', 'Incompatível'];
const SEM = '__sem__';
const ORDEM_LEADS = {
  recentes: 'created_at.desc', antigos: 'created_at.asc',
  nota: 'score.desc.nullslast,created_at.desc', nota_asc: 'score.asc.nullslast,created_at.desc',
  visto: 'visto.asc.nullslast,score.desc.nullslast',
};
const valorFiltro = v => String(v ?? '').replace(/[^\p{L}\p{N} ._@+\-]/gu, '').trim().slice(0, 60);
const fonteDe = l => (l.utm && l.utm.utm_source) || null;
function opcoes(leads) {
  const conta = f => {
    const m = new Map();
    for (const l of leads) { const v = f(l); m.set(v, (m.get(v) || 0) + 1); }
    return [...m].sort((a, b) => b[1] - a[1]).map(([valor, n]) => ({ valor: valor ?? SEM, n }));
  };
  return { vistos: conta(l => l.visto || null), origens: conta(fonteDe) };
}
const lim = n => Math.min(Math.max(Number(n) || 50, 1), 200);
const off = n => Math.max(Number(n) || 0, 0);
// Termo de busca seguro para o filtro do PostgREST: sem vírgula, parênteses, asterisco etc.
export const termo = q => String(q ?? '').normalize('NFC').replace(/[^\p{L}\p{N}@.+\- ]/gu, '').trim().slice(0, 60);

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
    ...painelDoArquivo(path),
  };
}

// Painel em desenvolvimento: reconstrói sessões e leads a partir do JSONL.
function painelDoArquivo(path) {
  async function ler() {
    let txt = '';
    try { txt = await readFile(path, 'utf8'); } catch { /* ainda sem arquivo */ }
    const sessions = new Map(), leads = new Map();
    for (const linha of txt.split('\n')) {
      if (!linha.trim()) continue;
      let e; try { e = JSON.parse(linha); } catch { continue; }
      if (e.type === 'session') {
        const s = sessions.get(e.sessionId) || { id: e.sessionId, created_at: e.at, status: 'parcial', lead_id: null };
        sessions.set(e.sessionId, { ...s, updated_at: e.at, nome: e.nome ?? s.nome, etapa: e.step ?? s.etapa, profile: e.profile ?? s.profile, answers: e.answers ?? s.answers, utm: e.utm ?? s.utm });
      } else if (e.type === 'session_complete') {
        const s = sessions.get(e.sessionId); if (s) Object.assign(s, { status: 'completo', lead_id: e.leadId, updated_at: e.at });
      } else if (e.type === 'lead') {
        const { type, at, ...row } = e; leads.set(e.id, { hubspot_status: 'pendente', ...row, created_at: at, updated_at: at });
      } else if (e.type === 'lead_update') {
        const l = leads.get(e.id); if (l) { const { type, at, id, ...patch } = e; Object.assign(l, patch, { updated_at: at }); }
      }
    }
    const desc = (a, b) => String(b.updated_at ?? b.created_at).localeCompare(String(a.updated_at ?? a.created_at));
    return { sessions: [...sessions.values()].sort(desc), leads: [...leads.values()].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))) };
  }
  const pagina = (rows, limit, offset) => ({ rows: rows.slice(off(offset), off(offset) + lim(limit)), total: rows.length });
  const tem = (q, ...campos) => { const t = termo(q).toLowerCase(); return !t || campos.some(c => String(c ?? '').toLowerCase().includes(t)); };
  return {
    async listLeads({ limit, offset, q, hubspot, classificacao, visto, origem, ordem } = {}) {
      const { leads } = await ler();
      const igual = (filtro, v) => !filtro || (filtro === SEM ? !v : v === valorFiltro(filtro));
      const filtrados = leads.filter(l => tem(q, l.nome, l.email, l.whatsapp)
        && (!HUBSPOT_STATUS.includes(hubspot) || l.hubspot_status === hubspot)
        && (!CLASSIFICACOES.includes(classificacao) || l.classificacao === classificacao)
        && igual(visto, l.visto) && igual(origem, fonteDe(l)));
      const nota = l => l.score ?? -Infinity;
      const cmps = {
        antigos: (a, b) => String(a.created_at).localeCompare(String(b.created_at)),
        nota: (a, b) => nota(b) - nota(a), nota_asc: (a, b) => (a.score ?? Infinity) - (b.score ?? Infinity),
        visto: (a, b) => (!a.visto) - (!b.visto) || String(a.visto ?? '').localeCompare(String(b.visto ?? '')) || nota(b) - nota(a),
      };
      const cmp = Object.hasOwn(cmps, ordem) ? cmps[ordem] : null;
      return pagina(cmp ? [...filtrados].sort(cmp) : filtrados, limit, offset);
    },
    async opcoesLeads() { return opcoes((await ler()).leads); },
    async listSessions({ limit, offset, status = 'parcial', q } = {}) {
      const { sessions } = await ler();
      return pagina(sessions.filter(s => (status !== 'parcial' && status !== 'completo' || s.status === status) && tem(q, s.nome)), limit, offset);
    },
    async getLead(id) { return (await ler()).leads.find(l => l.id === id) ?? null; },
    async getSession(id) { return (await ler()).sessions.find(s => s.id === id) ?? null; },
    async sessoesParaAnalise({ desde, ate } = {}) {
      return (await ler()).sessions.filter(s => (!desde || String(s.created_at) >= desde) && (!ate || String(s.created_at) <= ate));
    },
    async leadsParaAnalise({ desde, ate } = {}) {
      return (await ler()).leads.filter(l => (!desde || String(l.created_at) >= desde) && (!ate || String(l.created_at) <= ate));
    },
    async resumo() {
      const { sessions, leads } = await ler();
      const desde = new Date(Date.now() - 7 * 864e5).toISOString();
      return {
        conversas: sessions.length, parciais: sessions.filter(s => s.status === 'parcial').length,
        leads: leads.length, leads7: leads.filter(l => l.created_at >= desde).length,
        hubspotErro: leads.filter(l => l.hubspot_status === 'erro').length,
      };
    },
  };
}

export function createStoreFromEnv(env = process.env) {
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY) return createSupabaseStore({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY });
  return createFileStore(env.LEADS_FILE);
}
