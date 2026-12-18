# VisaFit, avaliação de vistos do RumoEUA

Avaliação gratuita em formato de conversa. O guia (Lucas) faz de 23 a 29 perguntas e um relatório se monta ao vivo ao lado, com a compatibilidade com 7 vistos americanos: EB-2 NIW, EB-1A, O-1, L-1, E-2, H-1B e green card por família.

- **Pontuação:** `calcScore` e `getClass` copiados sem alteração do VisaMatch (`developer-imigrareua/visamatchv2`, commit `e16b4ab`), em `public/js/scoring.js`.
- **Front:** HTML, CSS e JavaScript puro em módulos ES, sem build.
- **Servidor:** Express mínimo, que serve `public/` e recebe `POST /api/lead`.
- **Spec e plano:** `docs/superpowers/specs/` e `docs/superpowers/plans/`.

## Rodar

Requer Node 20 ou mais novo.

```bash
npm install
```

```bash
npm run dev
```

Abre em http://localhost:4173. Em produção, `npm start` usa a variável `PORT`, ou 3000 se ela não existir.

```bash
npm test
```

## Onde trocar as coisas

| O quê | Onde |
|---|---|
| Nome e cargo do guia, marca | `public/js/config.js` |
| Foto do guia | `public/assets/lucas.jpg` (256×256, recortada no rosto) |
| Logotipo VisaFit | `public/assets/visafit-logo.webp`/`.png` (topo, relatório), `visafit-logo-claro.*` (para fundo escuro), `visafit-mark.*`, `favicon.png` e `apple-touch-icon.png`. Fundo removido do arquivo original "Logo VisaFit tricolor com estrelas.png" |
| Identidade | Landing e relatório usam a paleta VisaFit (`--vf-*` em `tokens.css`: azul-marinho #152940, vermelho #A53338, branco quente #F9F5F0; Manrope e Inter). A conversa continua com a paleta WhatsApp |
| Fundo da conversa | `public/assets/doodles.svg`, padrão próprio usado como máscara (cor em `--chat-doodle`) |
| WhatsApp do botão final | `cta.whatsapp` em `public/js/config.js`, só dígitos com DDI (ex.: `5511999999999`). Vazio = botão oculto |
| Perguntas, opções e falas do guia | `public/js/script.js`. Os `value` de formação, profissão, fundos e negócios são as strings exatas que o `calcScore` lê: rode `npm test` depois de mexer |
| Regras de badges, alertas e diagnóstico | `public/js/results.js` |
| Cores, fontes e espaçamentos | `public/css/tokens.css` |

## Destino dos leads

Hoje cada lead vira uma linha em `data/leads.jsonl` (ou no caminho da variável `LEADS_FILE`).

⚠️ No Easypanel, o disco do container pode ser apagado a cada deploy. **Antes de ir para produção, troque o corpo de `saveLead()` em `server/leadStore.js`** por uma gravação no Supabase ou no HubSpot. A assinatura (`saveLead(lead) → Promise<void>`) continua a mesma, e o resto do app não muda.

O lead chega com o formato da spec §7: `{ lead, answers, profile, results, top, badges, utm, meta, receivedAt }`.

## Analytics

Eventos em `window.dataLayer`, prontos para o Google Tag Manager:

- `rumo_start`
- `rumo_step` (`index`, `question_id`, `block`)
- `rumo_badge` (`badge_id`)
- `rumo_path_reveal` (`visto`, `label`)
- `rumo_lead_submit` (`visto`, `label`, `partner`)
- `rumo_cta_click`

## Pendências

1. Número de WhatsApp do botão final.
2. Destino dos leads (Supabase e/ou HubSpot).
3. **Revisão jurídica:** os textos das perguntas, os níveis A/B/C/D, as frases do diagnóstico e os alertas são um rascunho e precisam passar por um advogado antes de ir ao ar.
