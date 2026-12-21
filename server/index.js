// Express: serve public/, recebe a conversa (POST /api/session, parcial) e o lead
// (POST /api/lead, concluído) e responde GET /health.
import express from 'express';
import compression from 'compression';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { isValidEmail, parseWhatsapp } from '../public/js/validate.js';
import { createStoreFromEnv } from './store.js';
import { diagnose, cleanUtm, syncHubspot as defaultSyncHubspot } from './leads.js';
import { createPainel } from './painel.js';

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const SESSION_ID = /^[A-Za-z0-9-]{8,64}$/;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
// Aparelho: o que a página informou; sem isso, deduzido do navegador (iPad novo passa por computador).
const DISPOSITIVOS = ['celular', 'tablet', 'computador'];
export function dispositivoDe(informado, ua = '') {
  if (DISPOSITIVOS.includes(informado)) return informado;
  if (/iPad|Tablet|Kindle|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'celular';
  return ua ? 'computador' : null;
}
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function createApp({ store = createStoreFromEnv(), syncHubspot = defaultSyncHubspot, hubspotToken = process.env.HUBSPOT_TOKEN, painelSenha = process.env.PAINEL_SENHA } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '200kb' }));

  app.get('/health', (req, res) => res.json({ ok: true, store: store.kind }));

  // Parcial: a cada resposta. Falha aqui não pode travar a conversa: responde 202 e loga.
  app.post('/api/session', async (req, res) => {
    const b = req.body;
    if (!isObj(b) || !SESSION_ID.test(String(b.sessionId)) || !isObj(b.profile)) return res.status(400).json({ ok: false, error: 'bad_session' });
    try {
      await store.upsertSession({
        sessionId: b.sessionId, step: str(b.step, 80), nome: str(b.nomeCompleto),
        profile: b.profile, answers: { vistos: Array.isArray(b.vistos) ? b.vistos : [], visto: str(b.visto, 80) || null, pergunta: str(b.pergunta, 300) || null, fim: b.fim === true, dispositivo: dispositivoDe(b.dispositivo, req.get('user-agent')) },
        utm: cleanUtm(b.utm),
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('[session] falha ao salvar:', err.message);
      res.status(202).json({ ok: false, error: 'save_failed' });
    }
  });

  app.post('/api/lead', async (req, res) => {
    const b = req.body;
    const lead = b?.lead;
    if (!isObj(lead)) return res.status(400).json({ ok: false, error: 'missing_lead' });
    if (!isValidEmail(lead.email)) return res.status(400).json({ ok: false, error: 'invalid_email' });
    if (!parseWhatsapp(lead.whatsapp).valid) return res.status(400).json({ ok: false, error: 'invalid_phone' });
    const profile = isObj(b.profile) ? b.profile : {};
    const sessionId = SESSION_ID.test(String(b.sessionId)) ? b.sessionId : randomUUID();
    const nome = str(lead.nomeCompleto) || str(profile.nomeCompleto) || str(lead.nome) || str(b.nome);
    const email = lead.email.trim().toLowerCase();
    const utm = cleanUtm(b.utm);
    const diag = diagnose(profile, b.vistos);
    try {
      // A sessão precisa existir antes do lead (chave estrangeira).
      await store.upsertSession({ sessionId, step: 'lead', nome, profile, answers: { vistos: diag.vistos, visto: diag.visto, fim: true, dispositivo: dispositivoDe(b.dispositivo, req.get('user-agent')) }, utm });
      const row = await store.insertLead({
        session_id: sessionId, nome: nome || '(sem nome)', email, whatsapp: lead.whatsapp,
        visto: diag.visto, score: diag.score, classificacao: diag.classificacao, partner: diag.partner,
        vistos: diag.vistos.map(v => ({ visto: v, score: diag.notas[v] })),
        profile, diagnosis: diag, utm,
      });
      await store.completeSession(sessionId, row.id);
      res.json({ ok: true, leadId: row.id, reportToken: row.report_token ?? null, diagnosis: diag });
      // Depois da resposta: a pessoa não espera o HubSpot.
      syncHubspot({ token: hubspotToken, store, leadId: row.id, nome, email, whatsapp: lead.whatsapp, diag, profile, utm })
        .catch(err => console.error('[hubspot] erro inesperado:', err.message));
    } catch (err) {
      console.error('[lead] falha ao salvar:', err.message);
      if (!res.headersSent) res.status(500).json({ ok: false, error: 'save_failed' });
    }
  });

  // Painel de administração (login com PAINEL_SENHA).
  app.use('/painel', createPainel({ store, syncHubspot, hubspotToken, senha: painelSenha }));
  // Navegadores pedem /favicon.ico por conta própria (aba, favoritos): entrega o mesmo ícone.
  app.get('/favicon.ico', (req, res) => res.type('image/png').sendFile(join(PUBLIC_DIR, 'assets', 'favicon.png'), { maxAge: '7d' }));
  app.get(['/admin', '/admin/'], (req, res) => res.redirect(301, '/painel'));

  // gzip em HTML, CSS, JS e JSON: o JS da página cai de ~240 KB para ~60 KB no celular.
  app.use(compression());

  // Imagens mudam pouco: 1 dia de cache. JS/CSS/HTML seguem revalidando (ETag) para
  // cada publicação aparecer na hora.
  app.use(express.static(PUBLIC_DIR, {
    setHeaders(res, filePath) {
      if (/\.(jpe?g|png|webp|svg|ico)$/i.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=86400');
    },
  }));

  // A ferramenta tem tela própria: /avaliacao serve a mesma página, que abre direto na conversa.
  app.get('/avaliacao', (req, res) => res.sendFile(join(PUBLIC_DIR, 'index.html')));
  app.get('/privacidade', (req, res) => res.sendFile(join(PUBLIC_DIR, 'privacidade.html')));
  app.get('/termos', (req, res) => res.sendFile(join(PUBLIC_DIR, 'termos.html')));

  // JSON quebrado ou body grande demais: responde em JSON, sem stack trace.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status && err.status < 500 ? err.status : 500;
    res.status(status).json({ ok: false, error: status === 500 ? 'server_error' : 'bad_request' });
  });

  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, () => console.log(`RumoEUA avaliação em http://localhost:${port}`));
}
