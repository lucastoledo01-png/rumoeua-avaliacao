// Liga tudo: o fluxo do VisaMatch (fluxo.js) falando pelo chat, relatório, lead e analytics.
import { CONFIG } from './config.js';
import { MESSAGES } from './script.js';
import { firstName, tratamento } from './text.js';
import { createChat, Cancelled } from './chat.js';
import { createReport } from './report.js';
import { appendLeadCard } from './lead.js';
import { canEdit, shouldFailOpen } from './flow.js';
import { formatWhatsapp } from './validate.js';
import { captureUtms } from './utm.js';
import { track } from './analytics.js';
import { whatsappLink } from './whatsapp.js';
import { renderDemo, renderHeroCard, renderScoreBars, animateHeroCard, heroChipTexts } from './demo.js';
import { initLandingMotion } from './landing-motion.js';
import { criarFluxo, novoEstado, ATALHO } from './fluxo.js';
import { validaMesAno, validaDataNascimento } from './fluxo-dados.js';
import { NOTA_PASSAPORTE } from './diagnostico.js';
import { notasDoPerfil, badgesDoPerfil, diagnosticoDoPerfil, camposDoPerfil, textoWhatsapp } from './resultado.js';
import { scoreDeltas } from './results.js';

const $ = sel => document.querySelector(sel);
const body = document.body;
// Conversa e relatório em telas alternadas (botão no cabeçalho) em qualquer largura, como no celular.
const isMobile = () => true;
const prefersReduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const report = createReport($('#report'));

const state = {
  notas: notasDoPerfil(novoEstado()),
  badges: [],
  seenBadges: new Set(),     // badges que já ganharam toast (não repete depois de editar)
  firedDynamic: new Set(),
  stage: 'flow',
  sending: false,            // lead em envio: bloqueia o lápis
  reportSeen: false,         // a pessoa já abriu o relatório (celular) por conta própria
  final: null,               // resultado do fluxo (montarResultado), no fim
  diag: null,
};
let runId = 0;
let fluxo = null;
const S = () => fluxo?.S ?? novoEstado();


const chat = createChat({
  root: $('#chat'),
  avatar: $('#guide-avatar'),
  guideName: CONFIG.guide.name,
  vars: () => {
    const nome = S().profile.nomeCompleto ?? S().nome ?? '';
    return { nome: firstName(nome), tratamento: tratamento(nome, CONFIG.guide.name) };
  },
  onEdit: qId => editFrom(qId),
  onTyping: on => {
    document.querySelectorAll('[data-guide-status]').forEach(n => { n.textContent = on ? 'digitando…' : 'online'; });
  },
});

// ── Utilidades ──────────────────────────────────────────────────
function setStage(stage) {
  state.stage = stage;
  body.dataset.stage = stage;
}

function setProgress(pct) {
  const bar = $('#progress');
  bar.querySelector('.progress__bar').style.width = `${pct}%`;
  bar.setAttribute('aria-valuenow', String(Math.round(pct)));
}
// A barra do fluxo vai de 0 a 100 até o resultado; na tela ela ocupa 0 a 85 (o resto é
// análise e lead). O borrão do relatório acompanha.
function progressoDoFluxo(pct) {
  const frac = Math.max(0, Math.min(100, pct)) / 100;
  setProgress(85 * frac);
  report.setLockProgress(frac);
}

// O relatório vira uma entrada no histórico: o Voltar do navegador (ou do celular)
// devolve à conversa em vez de sair da avaliação e perder as respostas.
function setPane(pane, { fromHistory = false } = {}) {
  if (!fromHistory && body.dataset.view === 'flow') {
    const inReport = history.state?.pane === 'report';
    if (pane === 'report' && !inReport) history.pushState({ view: 'flow', pane: 'report' }, '', location.href);
    if (pane === 'chat' && inReport) { history.back(); return; }
  }
  body.dataset.pane = pane;
  if (pane === 'report') {
    state.reportSeen = true;
    report.clearTab();
    window.scrollTo({ top: 0 });
    report.focusTitle();
  } else {
    returnToConversation();
  }
}

// Volta da aba Resultado: leva a pessoa de novo à pergunta aberta (ou ao card de lead).
function returnToConversation() {
  const chatRoot = $('#chat');
  const focusable = chatRoot.querySelector('.answer [aria-pressed="true"]')
    ?? chatRoot.querySelector('.answer .option, .answer input, [data-lead-card] input');
  const target = focusable?.closest('li') ?? chatRoot.lastElementChild;
  if (!target) return;
  chat.reveal(target, { instant: true });
  focusable?.focus({ preventScroll: true });
}

// ── Cada etapa respondida ───────────────────────────────────────
// Recalcula notas e badges a partir de S.profile, atualiza o relatório e salva a parcial.
function atualizarRelatorio({ celebrar = true } = {}) {
  const s = S();
  const prev = state.notas;
  state.notas = notasDoPerfil(s);
  state.badges = badgesDoPerfil(s, state.notas);
  const fresh = state.badges.filter(id => !state.seenBadges.has(id));
  fresh.forEach(id => state.seenBadges.add(id));
  for (const [campo, valor] of Object.entries(camposDoPerfil(s))) report.setField(campo, valor || '');
  report.update(state.notas, state.badges);
  if (!celebrar) return;
  const deltas = scoreDeltas(prev.visas, state.notas.visas);
  // Sem nome de visto: o relatório está bloqueado e o chip não pode entregar quem lidera.
  chat.showChips(deltas.slice(0, 1).map(d => `+${d.delta} pontos`));
  deltas.forEach(d => report.showDelta(d.visto, d.delta));
  fresh.forEach(id => report.unlockBadge(id));
  report.bumpTab(fresh.length);
  fresh.forEach(id => track('rumo_badge', { badge_id: id }));
}

// Falas dinâmicas entre as perguntas (sem nome de visto). Cada uma, uma vez só.
async function falasDinamicas() {
  const once = async (key, cond, extra) => {
    if (state.firedDynamic.has(key) || !cond) return;
    state.firedDynamic.add(key);
    await chat.say([MESSAGES.dynamic[key]], extra);
  };
  const n = state.badges.length;
  await once('firstBadge', n >= 1);
  await once('fiveBadges', n >= 5, { n });
  await once('halfway', (S().prog ?? 0) >= 50);
  await once('strongVisa', state.notas.visas.some(v => v.applicable && v.score >= 70));
}

// ── Adaptador do fluxo para o chat ──────────────────────────────
const MASCARA = { mesAno: 'mm/aaaa', dataNasc: 'dd/mm/aaaa' };
function perguntaDoChat(p) {
  const id = `h${p.idx}`;
  const agora = new Date();
  switch (p.tipo) {
    case 'opcoes':
      return { id, type: 'single', options: p.opcoes.map(o => ({ value: o, label: o })) };
    case 'multipla':
      return { id, type: 'multi', allowEmpty: true, options: p.opcoes.map(o => ({ value: o, label: o })) };
    case 'mesAno':
      return { id, type: 'masked', mask: MASCARA.mesAno, current: Boolean(p.atual), validate: v => validaMesAno(v, agora) };
    case 'dataNasc':
      return { id, type: 'masked', mask: MASCARA.dataNasc, validate: v => validaDataNascimento(v, agora) };
    default: // texto e textoAtalho
      return {
        id, type: 'text', free: true, maxLength: 500,
        placeholder: p.exemplo ? `Ex.: ${p.exemplo}` : 'Digite aqui',
        autocomplete: p.etapa === 'contact_name' ? 'name' : 'off',
        autocapitalize: p.modo === 'nome' ? 'words' : 'sentences',
        shortcut: p.tipo === 'textoAtalho' ? p.atalho : undefined,
      };
  }
}

// As falas dinâmicas entram no começo da etapa seguinte, antes da pergunta dela (nunca
// entre a pergunta e as opções).
let dinamicasPendentes = false;
async function antesDeFalar() {
  if (!dinamicasPendentes) return;
  dinamicasPendentes = false;
  await falasDinamicas();
}

// Última fala do guia (sem HTML): vai na parcial para o painel mostrar em que pergunta a pessoa parou.
let ultimaFala = '';
const semHtml = h => String(h).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

const io = {
  dizer: async html => { ultimaFala = semHtml(html); await antesDeFalar(); await chat.say([html]); },
  fato: async (icone, html) => { await antesDeFalar(); await chat.say([html], {}, { variant: 'fact', icon: icone }); },
  alerta: async html => { await antesDeFalar(); await chat.say([html], {}, { variant: 'alert' }); },
  pensar: () => {},
  pausa: () => {},
  async perguntar(p) {
    await antesDeFalar();
    const valor = await chat.ask(perguntaDoChat(p));
    if (p.tipo === 'textoAtalho' && valor && valor.shortcut) return ATALHO;
    return valor;
  },
  resposta(rotulo, idx) {
    chat.addUserBubble(`h${idx}`, rotulo, '', { editable: true });
  },
  // Começo de uma etapa: a anterior terminou (o S.profile já tem a resposta).
  marcar(idx, etapa) {
    chat.marker(`h${idx}`);
    if (idx > 0) {
      atualizarRelatorio();
      dinamicasPendentes = true;
      track('rumo_step', { index: idx, step: etapa });
      salvarParcial();
    }
  },
  progresso: pct => progressoDoFluxo(pct),
  fim: (s, final) => finish(final),
  erro: err => { console.error('[fluxo]', err); },
};

// Selos ao lado do cartão: um nasce embaixo, sobe e some; o próximo entra em seguida.
function startChips(root, texts) {
  if (!texts.length) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let i = 0;
  const spawn = () => {
    const chip = document.createElement('span');
    chip.className = 'glass glass--chip';
    chip.innerHTML = texts[i++ % texts.length];
    // Posição, desvio, inclinação e altura variam a cada selo, para não subirem em fila.
    const side = i % 2 ? 1 : -1, rnd = (lo, hi) => lo + Math.random() * (hi - lo);
    chip.style.setProperty('--left', `${side > 0 ? rnd(55, 75) : rnd(25, 45)}%`);
    chip.style.setProperty('--x', `${Math.round(rnd(-24, 24))}px`);
    chip.style.setProperty('--rot', `${rnd(-6, 6).toFixed(1)}deg`);
    chip.style.setProperty('--rise', `${-Math.round(rnd(120, 220))}px`);
    chip.style.animationDuration = `${rnd(2.8, 3.8).toFixed(2)}s`;
    root.append(chip);
    chip.addEventListener('animationend', () => chip.remove(), { once: true });
  };
  if (reduced) { root.innerHTML = `<span class="glass glass--chip is-still">${texts[0]}</span>`; return; }
  spawn();
  setInterval(() => { if (!document.hidden) spawn(); }, 1600);
}

// Só no computador de desenvolvimento: deixa o teste preencher o relatório.
if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) window.__vf = { report, state, chat, cartaoLiv, destino };

// ── Fim da conversa ─────────────────────────────────────────────
async function finish(final) {
  const my = runId;
  state.final = final;
  atualizarRelatorio({ celebrar: false });
  salvarParcial({ agora: true });
  report.endNudge(); // perguntas acabaram: o empurrão para o relatório não faz mais sentido
  setProgress(85);

  try {
    // 1. "Ver meu resultado" (o lápis continua valendo até aqui)
    await chat.say([MESSAGES.readyForResult]);
    if (my !== runId) return;
    chat.marker('__result');
    await chat.choose([{ value: 'go', label: MESSAGES.resultCta }], { id: '__result_choice', label: MESSAGES.resultCta });
    if (my !== runId) return;
    chat.addUserBubble('__result_bubble', MESSAGES.resultCta, '', { editable: false });

    // 2. análise
    setStage('analyzing');
    report.startAnalysis();
    setProgress(90);
    setStatus('analisando…');
    try {
      await chat.analyze(MESSAGES.analysis, prefersReduced() ? 600 : 2400);
    } finally {
      report.stopAnalysis();
      setStatus('online');
    }
    if (my !== runId) return;

    // 3. revelação: o visto principal do VisaMatch (maior nota entre os compatíveis)
    setStage('reveal');
    state.notas = notasDoPerfil(S(), final);
    report.update(state.notas, state.badges);
    const { top } = state.notas;
    report.revealPath(top);
    // O diagnóstico de verdade já entra (borrado) e o cadeado diz o que vai abrir.
    state.diag = diagnosticoDoPerfil(S(), { final, ...state.notas });
    report.setDiagnosis(state.diag);
    report.setLockText(lockTextAfterReveal(state.diag));
    report.celebrate();
    report.tabReady();
    track('rumo_path_reveal', { visto: top?.visto ?? null, label: top?.label ?? null });
    if (final.notaPassaporte) await chat.say([NOTA_PASSAPORTE], {}, { variant: 'alert' });
    await chat.say(MESSAGES.beforeLead);
    if (my !== runId) return;
    onFinish();
  } catch (err) {
    if (!(err instanceof Cancelled)) throw err;
  }
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
function lockTextAfterReveal(diag) {
  const partes = [];
  if (diag.fortes.length) partes.push(plural(diag.fortes.length, 'ponto forte', 'pontos fortes'));
  if (diag.lacunas.length) partes.push(plural(diag.lacunas.length, 'lacuna', 'lacunas'));
  if (diag.proximoNivel.length) partes.push('o seu próximo nível');
  const lista = partes.length ? `: a nota dos 7 vistos, ${partes.join(', ')}` : '';
  return `Deixe seu contato para liberar o relatório completo${lista}`;
}

function setStatus(text) {
  document.querySelectorAll('[data-guide-status]').forEach(n => { n.textContent = text; });
}

// ── Lead ────────────────────────────────────────────────────────
function onFinish() {
  setStage('lead');
  setProgress(92);
  appendLeadCard($('#chat'), { onSubmit: submitLead });
}

// Capturadas no carregamento, como no VisaMatch: sobrevivem a recarregar a página.
const UTMS = captureUtms(location.search, (() => { try { return localStorage; } catch { return null; } })());
function utmParams() {
  return { ...UTMS };
}

function buildPayload(contact) {
  const s = S();
  const final = state.final;
  return {
    sessionId: sessionId(),
    lead: { email: contact.email, whatsapp: contact.whatsapp, country: contact.country, nomeCompleto: s.profile.nomeCompleto ?? '' },
    profile: s.profile,
    visto: s.visto,
    vistos: final?.vistos ?? s.vistos,
    localScores: final?.localScores ?? {},
    utm: utmParams(),
  };
}

// ── Conversa parcial (/api/session) ─────────────────────────────
// Um id por conversa, guardado na aba. Cada etapa respondida vai ao servidor (debounce
// de 800 ms, sem esperar resposta e sem travar nada se falhar).
const SESSION_KEY = 'visafit-session-id';
let sessaoAtual = '';
function sessionId() {
  if (sessaoAtual) return sessaoAtual;
  try { sessaoAtual = sessionStorage.getItem(SESSION_KEY) || ''; } catch { /* sem storage */ }
  if (!sessaoAtual) {
    sessaoAtual = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
    try { sessionStorage.setItem(SESSION_KEY, sessaoAtual); } catch { /* ok */ }
  }
  return sessaoAtual;
}
// Lead aceito: a conversa acabou. Uma nova conversa nesta aba ganha outro id.
function encerrarSessao() {
  clearTimeout(parcialTimer);
  sessaoAtual = '';
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ok */ }
}
let parcialTimer = 0;
// Tipo de aparelho, para o painel. O iPad novo se apresenta como Mac: o toque denuncia.
function dispositivo() {
  const ua = navigator.userAgent || '';
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet';
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) return 'celular';
  return 'computador';
}

function salvarParcial({ agora = false } = {}) {
  clearTimeout(parcialTimer);
  const enviar = () => {
    const s = S();
    const body = {
      sessionId: sessionId(), step: s.step, nomeCompleto: s.profile.nomeCompleto ?? '',
      profile: s.profile, vistos: s.vistos, visto: s.visto, utm: utmParams(), pergunta: ultimaFala.slice(0, 300), fim: !!state.final, dispositivo: dispositivo(),
    };
    fetch('/api/session', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true,
    }).catch(() => { /* parcial: falha ignorada */ });
  };
  if (agora) enviar(); else parcialTimer = setTimeout(enviar, 800);
}

function setSending(on) {
  state.sending = on;
  if (on) body.dataset.sending = '';
  else delete body.dataset.sending;
}

// Envia o lead. Devolve o status HTTP (200 só com { ok: true }; 0 = rede/tempo esgotado).
async function postLead(payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch('/api/lead', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, dispositivo: dispositivo() }),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data.ok ? 200 : (res.status || 0);
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

// Lead guardado no aparelho quando o servidor falha; reenviado sozinho depois.
const PENDING_KEY = 'rumoeua-lead-pendente';
function queueLead(payload) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(payload)); } catch { /* sem storage: só não reenvia */ }
  scheduleFlush();
}
let flushTimer = 0;
let flushTries = 0;
function scheduleFlush() {
  clearTimeout(flushTimer);
  if (flushTries >= 20) return;
  flushTimer = setTimeout(flushPendingLead, 30000);
}
async function flushPendingLead() {
  let payload = null;
  try { payload = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null'); } catch { return; }
  if (!payload) return;
  flushTries++;
  if ((await postLead(payload)) === 200) {
    try { localStorage.removeItem(PENDING_KEY); } catch { /* ok */ }
    // O lead só conta quando o servidor aceita: aqui, no reenvio que deu certo.
    track('rumo_lead_submit', { visto: payload.visto ?? null, queued: true });
  } else {
    scheduleFlush();
  }
}

let leadFailures = 0;
async function submitLead(contact) {
  // Enquanto envia, o lápis fica bloqueado: o lead salvo tem que bater com a tela final.
  setSending(true);
  const payload = buildPayload(contact);
  try {
    const status = await postLead(payload);
    if (status === 200) {
      leadFailures = 0;
      encerrarSessao();
      unlockAfterLead(contact);
      return;
    }
    leadFailures++;
    // Depois de 2 falhas de rede/servidor, não trava a pessoa: libera e reenvia sozinho.
    if (shouldFailOpen(leadFailures, status)) {
      queueLead(payload);
      encerrarSessao(); // o reenvio usa o id que já está no payload guardado
      unlockAfterLead(contact, { queued: true });
      return;
    }
    throw new Error(`lead_${status}`);
  } finally {
    setSending(false);
  }
}

async function unlockAfterLead(contact, { queued = false } = {}) {
  const { top } = state.notas;
  runId++;
  setStage('done');
  setProgress(100);
  // O card some e vira a bolha da pessoa com o contato (ajuda a notar erro de digitação).
  $('#chat [data-lead-card]')?.remove();
  chat.addUserBubble('__lead', `${contact.email} · ${formatWhatsapp(contact.whatsapp)}`, '', { editable: false });
  report.setDiagnosis(state.diag);
  report.unlockReport();
  const reportItem = $('[data-wa-report]');
  if (reportItem) reportItem.textContent = 'Relatório completo liberado';
  const dest = destino();
  report.setCta(dest.href, () => track('rumo_cta_click', { origem: 'relatorio', destino: dest.tipo }), dest.label);
  document.getElementById('report-cta-box')?.setAttribute('data-tipo', dest.tipo);
  report.tabReady();
  // Lead conta só com o servidor aceitando (200). Na fila, conta quando o reenvio der certo.
  if (!queued) track('rumo_lead_submit', { visto: top?.visto ?? null, label: top?.label ?? null, partner: top?.partner ?? null, queued: false });
  try {
    await chat.say(queued ? [MESSAGES.leadQueued, MESSAGES.afterLead[1]] : MESSAGES.afterLead);
    await finalChoices();
  } catch (err) {
    if (!(err instanceof Cancelled)) throw err;
  }
}

// Para onde o relatório leva: a LIV só para quem se qualifica (parceiro 'liv', mesma regra do
// VisaMatch); quem não se qualifica vai para o Instagram do Rumo EUA.
function destino() {
  const qualificado = state.notas?.top?.partner === 'liv';
  if (qualificado) {
    const href = linkWhatsapp();
    if (href) return { tipo: 'liv', href, label: MESSAGES.finalOptions.specialist, depois: MESSAGES.afterSpecialist };
  }
  return { tipo: 'instagram', href: CONFIG.cta.instagram, label: MESSAGES.finalOptions.instagram, depois: MESSAGES.afterInstagram };
}

function cartaoLiv(link) {
  const visto = state.notas?.top?.visto;
  return `<img class="tpl__img" src="/assets/liv-time.webp" width="960" height="562" alt="Advogados da LIV Immigration Law" loading="lazy">`
    + `<strong class="tpl__title">LIV Immigration Law</strong>`
    + `<span class="tpl__text">Escritório de advocacia licenciado nos EUA, especializado em vistos de trabalho e Green Card${visto ? `. Pode cuidar do seu caso de ${visto}` : ''}.</span>`
    + `<a class="tpl__btn" href="${link}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>${MESSAGES.finalOptions.specialist}</a>`;
}

function linkWhatsapp() {
  return whatsappLink(CONFIG.cta.whatsapp, textoWhatsapp({ S: S(), top: state.notas.top, diagnostico: state.diag, marca: CONFIG.brand.name }));
}

// Fim da conversa sempre com um próximo passo.
async function finalChoices() {
  const options = [{ value: 'diagnosis', label: MESSAGES.finalOptions.diagnosis }];
  const dest = destino();
  const link = dest.href;
  if (dest.tipo === 'liv') {
    // Igual a um modelo de mensagem do WhatsApp: foto no cabeçalho, texto e o botão embaixo.
    await chat.say([cartaoLiv(link)], {}, { variant: 'template' });
    document.querySelector('#chat .bubble--template:last-of-type a')?.addEventListener('click', () => track('rumo_cta_click', { origem: 'chat', destino: 'liv' }));
  } else if (link) options.push({ value: 'specialist', label: dest.label, href: link });
  while (options.length) {
    const choice = await chat.choose(options, { id: '__final', label: 'Próximo passo' });
    const picked = options.splice(options.findIndex(o => o.value === choice), 1)[0];
    chat.addUserBubble('__final', picked.label, '', { editable: false });
    if (choice === 'diagnosis') {
      if (isMobile()) setPane('report');
      requestAnimationFrame(() => report.scrollToDiagnosis());
      await chat.say([MESSAGES.afterDiagnosis]);
    } else {
      track('rumo_cta_click', { origem: 'chat', destino: dest.tipo });
      await chat.say([dest.depois], { link });
    }
  }
}

// ── Edição pelo lápis ───────────────────────────────────────────
// O balão da resposta guarda o índice do snapshot da etapa (h<idx>). Voltar apaga a
// conversa dali em diante e roda o fluxo de novo a partir do snapshot (rebobinaPara).
function editFrom(qId) {
  if (!canEdit(state) || !fluxo) return;
  const idx = Number(String(qId).replace(/^h/, ''));
  if (!Number.isInteger(idx) || !S().history[idx]) return;
  runId++;
  chat.truncateFrom(`h${idx}`);
  $('#chat [data-lead-card]')?.remove();
  state.final = null;
  state.diag = null;
  if (state.stage !== 'flow') { setStage('flow'); report.resetPath(); report.lockReport(); report.stopAnalysis(); report.clearTab(); setStatus('online'); }
  fluxo.rebobinar(idx);
  atualizarRelatorio({ celebrar: false });
}

// ── Início ──────────────────────────────────────────────────────
const FLOW_PATH = '/avaliacao';

async function start() {
  body.dataset.view = 'flow';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F9F5F0');
  // Tela própria da ferramenta: muda o endereço (mantendo as UTMs) para o voltar do navegador levar à landing.
  if (location.pathname !== FLOW_PATH) history.pushState({ view: 'flow' }, '', FLOW_PATH + location.search);
  window.scrollTo({ top: 0 });
  sessionId();
  track('rumo_start');
  report.update(state.notas, state.badges);
  progressoDoFluxo(0);
  const my = runId;
  chat.system('Hoje');
  try {
    await chat.say(MESSAGES.intro);
  } catch (err) {
    if (!(err instanceof Cancelled)) throw err;
    return;
  }
  if (my !== runId) return;
  fluxo = criarFluxo({ io, utms: utmParams });
  fluxo.iniciar();
}

function initStatic() {
  const demo = document.getElementById('demo-report');
  if (demo) renderDemo(demo);
  const hero = document.getElementById('hero-card');
  if (hero) { renderHeroCard(hero); animateHeroCard(hero); }
  const chips = document.querySelector('[data-hero-chips]');
  if (chips) startChips(chips, heroChipTexts());
  const bars = document.querySelector('[data-score-bars]');
  if (bars) renderScoreBars(bars);
  initLandingMotion();
  document.querySelectorAll('[data-guide-name]').forEach(n => { n.textContent = CONFIG.guide.name; });
  document.querySelectorAll('[data-guide-role]').forEach(n => { n.textContent = CONFIG.guide.role; });
  document.querySelectorAll('[data-guide-photo], #guide-avatar').forEach(img => { img.src = CONFIG.guide.photo; });
  const date = $('[data-report-date]');
  if (date) {
    const txt = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date());
    date.textContent = txt.charAt(0).toUpperCase() + txt.slice(1); // "Novembro de 2026"
  }
  // Salvar em PDF: a impressão do navegador (sem biblioteca, nada a mais para baixar). No iPhone e
  // no Android abre a folha do sistema, de onde dá para salvar o PDF ou mandar pelo WhatsApp.
  document.getElementById('report-pdf')?.addEventListener('click', () => {
    track('rumo_pdf', {});
    if (isMobile()) setPane('report');
    requestAnimationFrame(() => window.print());
  });
  document.querySelectorAll('[data-pane-tab]').forEach(btn =>
    btn.addEventListener('click', () => setPane(btn.dataset.paneTab)));
  let started = false;
  document.querySelectorAll('[data-action="start"]').forEach(el => el.addEventListener('click', e => {
    e.preventDefault();
    if (started) return;
    started = true;
    start();
  }));
  // Lista de conversas (WhatsApp Web): a prévia mostra a última fala do guia.
  const preview = $('[data-wa-preview]');
  const time = $('[data-wa-time]');
  const chatList = $('#chat');
  if (preview && chatList) {
    new MutationObserver(() => {
      const last = [...chatList.querySelectorAll('.msg--guide .bubble')].pop();
      if (!last) return;
      const copy = last.cloneNode(true);
      copy.querySelectorAll('.bubble__meta').forEach(n => n.remove());
      const text = copy.textContent.trim();
      if (text) preview.textContent = text;
      if (time) time.textContent = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date());
    }).observe(chatList, { childList: true, subtree: true, characterData: true });
  }
  // Voltar do navegador na conversa: recarrega a landing limpa.
  window.addEventListener('popstate', () => {
    if (body.dataset.view !== 'flow') return;
    if (location.pathname !== FLOW_PATH) { location.reload(); return; }
    const pane = history.state?.pane === 'report' ? 'report' : 'chat';
    if (body.dataset.pane !== pane) setPane(pane, { fromHistory: true });
  });
  // Link direto para /avaliacao abre a conversa sem passar pela landing.
  if (location.pathname === FLOW_PATH) { started = true; start(); }
  flushPendingLead();
}

initStatic();
