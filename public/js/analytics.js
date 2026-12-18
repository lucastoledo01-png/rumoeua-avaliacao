// Analytics do VisaFit (contas do Rumo EUA).
// GA4: propriedade "VisaFit - Rumo EUA", fluxo "VisaFit site".
// Clarity: projeto "VisaFit".
// Todo evento vai para window.dataLayer (lido pelo GA4 e por um Tag Manager, se um dia entrar)
// e para o Clarity. O lead vira também o evento recomendado do GA4 `generate_lead`.
export const GA4_ID = 'G-C33N704HD0';
export const CLARITY_ID = 'zv3miu5k3h';

const host = typeof location !== 'undefined' ? location.hostname : '';
// Em desenvolvimento não carrega nada (para não sujar os relatórios), a não ser com ?analytics=1.
const ativo = typeof window !== 'undefined'
  && (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) || /[?&]analytics=1\b/.test(location.search));

function gtag() { (window.dataLayer ||= []).push(arguments); }

function carregar(src) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

if (ativo) {
  window.dataLayer ||= [];
  window.gtag = gtag;
  gtag('js', new Date());
  gtag('config', GA4_ID);
  carregar(`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`);

  window.clarity ||= function () { (window.clarity.q ||= []).push(arguments); };
  carregar(`https://www.clarity.ms/tag/${CLARITY_ID}`);
}

export function track(event, params = {}) {
  (window.dataLayer ||= []).push({ event, ...params });
  if (!ativo) return;
  gtag('event', event, params);
  if (event === 'rumo_lead_submit') gtag('event', 'generate_lead', { visto: params.visto ?? null });
  try {
    window.clarity('event', event);
    if (event === 'rumo_lead_submit') window.clarity('set', 'lead', 'sim');
  } catch { /* Clarity ainda carregando: a fila guarda a chamada */ }
}
