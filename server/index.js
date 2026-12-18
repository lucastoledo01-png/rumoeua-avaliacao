// Express mínimo: serve public/, recebe POST /api/lead e responde GET /health.
import express from 'express';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { isValidEmail, parseWhatsapp } from '../public/js/validate.js';
import { saveLead as defaultSaveLead } from './leadStore.js';

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function createApp({ saveLead = defaultSaveLead } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (req, res) => res.json({ ok: true }));

  app.post('/api/lead', async (req, res) => {
    const lead = req.body?.lead;
    if (!lead || typeof lead !== 'object') return res.status(400).json({ ok: false, error: 'missing_lead' });
    if (!isValidEmail(lead.email)) return res.status(400).json({ ok: false, error: 'invalid_email' });
    if (!parseWhatsapp(lead.whatsapp).valid) return res.status(400).json({ ok: false, error: 'invalid_phone' });
    try {
      await saveLead({ ...req.body, receivedAt: new Date().toISOString() });
      res.json({ ok: true });
    } catch (err) {
      console.error('[lead] falha ao salvar:', err.message);
      res.status(500).json({ ok: false, error: 'save_failed' });
    }
  });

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
