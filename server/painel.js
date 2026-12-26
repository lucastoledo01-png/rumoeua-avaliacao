// Painel de administração do VisaFit em /painel: leads, conversas parciais e o detalhe
// de cada pessoa. Login com a senha da variável PAINEL_SENHA (cookie de 30 dias,
// 5 tentativas erradas por IP a cada 15 minutos). Sem PAINEL_SENHA o painel fica desligado.
import express from 'express';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { analisar } from './analise.js';

const PAGINAS = join(dirname(fileURLToPath(import.meta.url)), 'painel');
const COOKIE = 'vf_painel';
const VALIDADE_MS = 30 * 864e5;
const JANELA_MS = 15 * 60e3;
const MAX_TENTATIVAS = 5;

const sha = v => createHash('sha256').update(String(v)).digest();
const igual = (a, b) => timingSafeEqual(sha(a), sha(b));

export function createPainel({ store, syncHubspot, hubspotToken, senha, agora = () => Date.now() }) {
  const router = express.Router();
  // A chave do cookie depende da senha: trocar a senha derruba todas as sessões.
  const chave = senha ? sha(`visafit-painel:${senha}`) : null;
  const assinar = exp => createHmac('sha256', chave).update(String(exp)).digest('base64url');
  const tentativas = new Map();

  function autenticado(req) {
    if (!chave) return false;
    const bruto = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
    const [exp, assinatura] = (bruto ? decodeURIComponent(bruto.slice(COOKIE.length + 1)) : '').split('.');
    if (!exp || !assinatura || Number(exp) < agora()) return false;
    return igual(assinatura, assinar(exp));
  }

  function ipDe(req) {
    return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  }

  function cookie(req, valor, maxAge) {
    const https = req.secure || req.headers['x-forwarded-proto'] === 'https';
    return `${COOKIE}=${encodeURIComponent(valor)}; Path=/painel; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(maxAge / 1000)}${https ? '; Secure' : ''}`;
  }

  router.use((req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
    if (!chave) return res.status(503).type('text').send('Painel desligado: defina PAINEL_SENHA no ambiente do serviço.');
    next();
  });

  router.get('/', (req, res) => res.sendFile(join(PAGINAS, autenticado(req) ? 'painel.html' : 'entrar.html')));
  // Relatório do lead, remontado das respostas guardadas com o mesmo código do site (nada a mais salvo).
  router.get('/relatorio/:id', (req, res) => (autenticado(req) ? res.sendFile(join(PAGINAS, 'relatorio.html')) : res.redirect(303, '/painel')));

  router.post('/entrar', express.urlencoded({ extended: false, limit: '2kb' }), (req, res) => {
    const ip = ipDe(req);
    const t = tentativas.get(ip);
    if (t && agora() - t.inicio > JANELA_MS) tentativas.delete(ip);
    const atual = tentativas.get(ip);
    if (atual && atual.n >= MAX_TENTATIVAS) return res.redirect(303, '/painel?erro=bloqueado');
    if (typeof req.body?.senha !== 'string' || !igual(req.body.senha, senha)) {
      tentativas.set(ip, { inicio: atual?.inicio ?? agora(), n: (atual?.n ?? 0) + 1 });
      return res.redirect(303, '/painel?erro=senha');
    }
    tentativas.delete(ip);
    const exp = agora() + VALIDADE_MS;
    res.set('Set-Cookie', cookie(req, `${exp}.${assinar(exp)}`, VALIDADE_MS)).redirect(303, '/painel');
  });

  router.post('/sair', (req, res) => res.set('Set-Cookie', cookie(req, '', 0)).redirect(303, '/painel'));

  // Daqui para baixo, só com login.
  const api = express.Router();
  api.use((req, res, next) => (autenticado(req) ? next() : res.status(401).json({ ok: false, error: 'login' })));

  const pagina = q => ({ limit: q.limit, offset: q.offset, q: typeof q.q === 'string' ? q.q : '' });
  const tratar = fn => async (req, res) => {
    try { await fn(req, res); } catch (err) {
      console.error('[painel]', err.message);
      res.status(500).json({ ok: false, error: 'falha_ao_ler' });
    }
  };

  api.get('/resumo', tratar(async (req, res) => res.json({ ok: true, ...(await store.resumo()) })));
  // Análise: dias=7|30|90|0 (0 = tudo).
  api.get('/analise', tratar(async (req, res) => {
    // Período: de/ate (AAAA-MM-DD, dias inteiros no horário de Brasília) ou dias=7|30|90|0 (0 = tudo).
    const DATA = /^\d{4}-\d{2}-\d{2}$/;
    const de = DATA.test(req.query.de) ? req.query.de : null;
    const ate = DATA.test(req.query.ate) ? req.query.ate : null;
    if (de || ate) {
      const inicio = de ? new Date(`${de}T00:00:00-03:00`).toISOString() : null;
      const fim = ate ? new Date(`${ate}T23:59:59.999-03:00`).toISOString() : null;
      const [sessoes, leads] = await Promise.all([store.sessoesParaAnalise({ desde: inicio, ate: fim }), store.leadsParaAnalise({ desde: inicio, ate: fim })]);
      return res.json({ ok: true, de, ate, ...analisar(sessoes, leads, { de, ate }) });
    }
    const dias = [7, 30, 90, 0].includes(Number(req.query.dias)) ? Number(req.query.dias) : 30;
    const desde = dias ? new Date(agora() - dias * 864e5).toISOString() : null;
    const [sessoes, leads] = await Promise.all([store.sessoesParaAnalise({ desde }), store.leadsParaAnalise({ desde })]);
    res.json({ ok: true, dias, ...analisar(sessoes, leads, { dias }) });
  }));
  api.get('/leads', tratar(async (req, res) => {
    const texto = k => (typeof req.query[k] === 'string' ? req.query[k] : '');
    res.json({ ok: true, ...(await store.listLeads({ ...pagina(req.query), hubspot: texto('hubspot'), classificacao: texto('classificacao'), visto: texto('visto'), origem: texto('origem'), ordem: texto('ordem') })) });
  }));
  // Valores que existem hoje nos leads, para montar os filtros de visto e origem.
  api.get('/leads/opcoes', tratar(async (req, res) => res.json({ ok: true, ...(await store.opcoesLeads()) })));
  api.get('/conversas', tratar(async (req, res) => {
    res.json({ ok: true, ...(await store.listSessions({ ...pagina(req.query), status: String(req.query.status || 'parcial') })) });
  }));
  api.get('/leads/:id', tratar(async (req, res) => {
    const lead = await store.getLead(req.params.id);
    if (!lead) return res.status(404).json({ ok: false, error: 'nao_encontrado' });
    res.json({ ok: true, lead });
  }));
  api.get('/conversas/:id', tratar(async (req, res) => {
    const sessao = await store.getSession(req.params.id);
    if (!sessao) return res.status(404).json({ ok: false, error: 'nao_encontrado' });
    res.json({ ok: true, sessao });
  }));
  // Reenviar ao HubSpot um lead que falhou ou ficou pendente.
  api.post('/leads/:id/hubspot', tratar(async (req, res) => {
    const lead = await store.getLead(req.params.id);
    if (!lead) return res.status(404).json({ ok: false, error: 'nao_encontrado' });
    if (lead.hubspot_status === 'enviado') return res.status(409).json({ ok: false, error: 'ja_enviado' });
    const diag = lead.diagnosis || { visto: lead.visto, score: lead.score, vistos: [], notas: {} };
    await syncHubspot({
      token: hubspotToken, store, leadId: lead.id, nome: lead.nome, email: lead.email, whatsapp: lead.whatsapp,
      diag, profile: lead.profile || {}, utm: lead.utm || {},
    });
    res.json({ ok: true, lead: await store.getLead(lead.id) });
  }));

  router.use('/api', api);
  return router;
}
