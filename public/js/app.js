// Liga tudo: estado da avaliação, laço de perguntas, relatório, lead e analytics.
import { CONFIG } from './config.js';
import { BLOCKS, QUESTIONS, MESSAGES } from './script.js';
import { visibleQuestions, buildProfile } from './mapping.js';
import { computeResults, scoreDeltas, unlockedBadges, computeDiagnosis } from './results.js';
import { firstName, cleanName, tratamento } from './text.js';
import { createChat, Cancelled } from './chat.js';
import { createReport } from './report.js';
import { appendLeadCard } from './lead.js';
import { canEdit, afterMessages, shouldFailOpen, milestoneBump } from './flow.js';
import { formatWhatsapp } from './validate.js';
import { captureUtms } from './utm.js';
import { track } from './analytics.js';
import { buildWhatsappText, whatsappLink } from './whatsapp.js';
import { renderDemo, renderHeroCard, renderScoreBars, animateHeroCard, heroChipTexts } from './demo.js';
import { initLandingMotion } from './landing-motion.js';

const $ = sel => document.querySelector(sel);
const body = document.body;
// Conversa e relatório em telas alternadas (botão no cabeçalho) em qualquer largura, como no celular.
const isMobile = () => true;
const prefersReduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const report = createReport($('#report'));

const state = {
  answers: {},
  memo: {},                  // respostas antigas, para pré-marcar depois de uma edição
  results: computeResults({}),
  badges: [],
  seenBadges: new Set(),     // badges que já ganharam toast (não repete depois de editar)
  firedDynamic: new Set(),
  stage: 'flow',
  sending: false,            // lead em envio: bloqueia o lápis
  reportSeen: false,         // a pessoa já abriu o relatório (celular) por conta própria
};
let runId = 0;

const SHORT = { 'EB-2 NIW': 'NIW', 'Family Based': 'FAMILY' };
const shortName = visto => SHORT[visto] ?? visto;
const FIELD_OF = { nome: 'nome', objetivo: 'objetivo', profissao: 'profissao', formacao: 'formacao' };

const chat = createChat({
  root: $('#chat'),
  avatar: $('#guide-avatar'),
  guideName: CONFIG.guide.name,
  vars: () => {
    const nome = state.answers.nome ?? state.memo.nome ?? '';
    return { nome: firstName(nome), tratamento: tratamento(nome, CONFIG.guide.name) };
  },
  onEdit: qId => editFrom(qId),
  onTyping: on => {
    document.querySelectorAll('[data-guide-status]').forEach(n => { n.textContent = on ? 'digitando…' : 'online'; });
  },
});

// ── Utilidades ──────────────────────────────────────────────────
function labelFor(q, value) {
  if (q.type === 'text') return cleanName(value);
  const label = v => q.options.find(o => o.value === v)?.label ?? v;
  return Array.isArray(value) ? value.map(label).join(', ') : label(value);
}

function setStage(stage) {
  state.stage = stage;
  body.dataset.stage = stage;
}

// Barra de progresso: as 10 primeiras respostas pesam 2, as seguintes 1,2 (anda mais rápido no começo).
const weight = k => 2 * Math.min(k, 10) + 1.2 * Math.max(k - 10, 0);
function setProgress(pct) {
  const bar = $('#progress');
  bar.querySelector('.progress__bar').style.width = `${pct}%`;
  bar.setAttribute('aria-valuenow', String(Math.round(pct)));
}
function updateProgress() {
  const visible = visibleQuestions(state.answers);
  const answered = visible.filter(q => q.id in state.answers).length;
  setProgress((85 * weight(answered)) / weight(visible.length));
  report.setLockProgress(visible.length ? answered / visible.length : 0);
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

// ── Cada resposta ───────────────────────────────────────────────
async function handleAnswer(q, value, index) {
  state.answers[q.id] = value;
  delete state.memo[q.id];

  // 1. recalcula
  const prev = state.results;
  state.results = computeResults(state.answers);
  const deltas = scoreDeltas(prev.visas, state.results.visas);
  state.badges = unlockedBadges(state.answers, state.results);
  const fresh = state.badges.filter(id => !state.seenBadges.has(id));
  fresh.forEach(id => state.seenBadges.add(id));

  // 2. relatório
  if (FIELD_OF[q.id]) report.setField(FIELD_OF[q.id], labelFor(q, value));
  report.update(state.results, state.badges);

  // 3. chips "+N VISTO"
  // Sem nome de visto: o relatório está bloqueado e o chip não pode entregar quem lidera.
  chat.showChips(deltas.slice(0, 1).map(d => `+${d.delta} pontos`));
  deltas.forEach(d => report.showDelta(d.visto, d.delta));

  // 4. toasts das badges novas; o botão Relatório só conta marcos
  fresh.forEach(id => report.unlockBadge(id));
  const blockQs = visibleQuestions(state.answers).filter(x => x.block === q.block);
  const blockDone = blockQs[blockQs.length - 1]?.id === q.id && blockQs.every(x => x.id in state.answers);
  report.bumpTab(milestoneBump({ freshBadges: fresh.length, blockDone }));

  updateProgress();

  // 6. analytics (antes das mensagens, que podem ser canceladas por uma edição)
  track('rumo_step', { index, question_id: q.id, block: q.block });
  fresh.forEach(id => track('rumo_badge', { badge_id: id }));

  // 5. mensagens: depois da pergunta, dinâmicas e fim de bloco
  const msgs = [...afterMessages(MESSAGES, q.id, state.reportSeen)];
  await chat.say(msgs);
  if (msgs.some(m => m.includes('data-onboarding'))) report.onboarding();
  await sayDynamic();
  if (blockDone) {
    const n = BLOCKS.findIndex(b => b.id === q.block) + 1;
    chat.system(`Bloco ${n} de ${BLOCKS.length} concluído`);
    await chat.say([MESSAGES.blockDone[q.block]]);
    // Número ao vivo: quem lidera até aqui (menos no último bloco, que leva à revelação).
    // Aviso genérico, uma vez só: o nome do visto que lidera fica para o fim.
    if (state.results.top && n < BLOCKS.length && !state.firedDynamic.has('leader')) {
      state.firedDynamic.add('leader');
      await chat.say([MESSAGES.dynamic.leader]);
    }
  }
}

async function sayDynamic() {
  const once = async (key, cond, extra) => {
    if (state.firedDynamic.has(key) || !cond) return;
    state.firedDynamic.add(key);
    await chat.say([MESSAGES.dynamic[key]], extra);
  };
  const n = state.badges.length;
  await once('firstBadge', n >= 1);
  await once('fiveBadges', n >= 5, { n });
  const visible = visibleQuestions(state.answers);
  const answered = visible.filter(q => q.id in state.answers).length;
  await once('halfway', answered >= Math.ceil(visible.length / 2) && answered < visible.length);
  const strong = state.results.visas.find(v => v.applicable && v.score >= 70);
  await once('strongVisa', Boolean(strong));
}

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

// ── Laço principal ──────────────────────────────────────────────
async function run() {
  const my = ++runId;
  try {
    for (;;) {
      const next = visibleQuestions(state.answers).find(q => !(q.id in state.answers));
      if (!next) break;
      const prev = state.answers[next.id] ?? state.memo[next.id];
      const value = await chat.ask(next, prev);
      if (my !== runId) return;
      chat.addUserBubble(next.id, labelFor(next, value), next.title);
      const index = visibleQuestions({ ...state.answers, [next.id]: value }).findIndex(q => q.id === next.id) + 1;
      await handleAnswer(next, value, index);
      if (my !== runId) return;
    }
    await finish(my);
  } catch (err) {
    if (!(err instanceof Cancelled)) throw err;
  }
}

async function finish(my) {
  report.endNudge(); // perguntas acabaram: o empurrão para o relatório não faz mais sentido
  setProgress(85);

  // 1. "Ver meu resultado" (o lápis continua valendo até aqui)
  await chat.say([MESSAGES.readyForResult]);
  if (my !== runId) return;
  await chat.choose([{ value: 'go', label: MESSAGES.resultCta }], { id: '__result', label: MESSAGES.resultCta });
  if (my !== runId) return;
  chat.addUserBubble('__result', MESSAGES.resultCta, '', { editable: false });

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

  // 3. revelação
  setStage('reveal');
  const { top } = state.results;
  report.revealPath(top);
  // O diagnóstico de verdade já entra (borrado) e o cadeado diz o que vai abrir.
  const diag = computeDiagnosis(state.answers, state.results);
  report.setDiagnosis(diag);
  report.setLockText(lockTextAfterReveal(diag));
  report.celebrate();
  report.tabReady();
  track('rumo_path_reveal', { visto: top?.visto ?? null, label: top?.label ?? null });
  await chat.say(MESSAGES.beforeLead);
  if (my !== runId) return;
  onFinish();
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
  const { visas, top } = state.results;
  return {
    lead: { nome: cleanName(state.answers.nome), email: contact.email, whatsapp: contact.whatsapp },
    answers: visibleQuestions(state.answers).filter(q => q.id in state.answers).map(q => ({ id: q.id, value: state.answers[q.id] })),
    profile: buildProfile(state.answers),
    results: visas.map(({ visto, score, label, classificacao, partner, applicable }) => ({ visto, score, label, classificacao, partner, applicable })),
    top: top ? { visto: top.visto, score: top.score, label: top.label, classificacao: top.classificacao, partner: top.partner } : null,
    badges: state.badges,
    utm: utmParams(),
    meta: { version: 1, ts: new Date().toISOString(), ua: navigator.userAgent },
  };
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
      body: JSON.stringify(payload),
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
      unlockAfterLead(contact);
      return;
    }
    leadFailures++;
    // Depois de 2 falhas de rede/servidor, não trava a pessoa: libera e reenvia sozinho.
    if (shouldFailOpen(leadFailures, status)) {
      queueLead(payload);
      unlockAfterLead(contact, { queued: true });
      return;
    }
    throw new Error(`lead_${status}`);
  } finally {
    setSending(false);
  }
}

async function unlockAfterLead(contact, { queued = false } = {}) {
  const { top } = state.results;
  runId++;
  setStage('done');
  setProgress(100);
  // O card some e vira a bolha da pessoa com o contato (ajuda a notar erro de digitação).
  $('#chat [data-lead-card]')?.remove();
  chat.addUserBubble('__lead', `${contact.email} · ${formatWhatsapp(contact.whatsapp)}`, '', { editable: false });
  const diag = computeDiagnosis(state.answers, state.results);
  report.setDiagnosis(diag);
  report.unlockReport();
  const reportItem = $('[data-wa-report]');
  if (reportItem) reportItem.textContent = 'Relatório completo liberado';
  const link = whatsappLink(CONFIG.cta.whatsapp, buildWhatsappText({ answers: state.answers, results: state.results, diagnosis: diag, brand: CONFIG.brand.name }));
  report.setCta(link, () => track('rumo_cta_click', { origem: 'relatorio' }));
  report.tabReady();
  track('rumo_lead_submit', { visto: top?.visto ?? null, label: top?.label ?? null, partner: top?.partner ?? null, queued });
  try {
    await chat.say(queued ? [MESSAGES.leadQueued, MESSAGES.afterLead[1]] : MESSAGES.afterLead);
    await finalChoices();
  } catch (err) {
    if (!(err instanceof Cancelled)) throw err;
  }
}

// Fim da conversa sempre com um próximo passo.
async function finalChoices() {
  const { top } = state.results;
  const options = [{ value: 'diagnosis', label: MESSAGES.finalOptions.diagnosis }];
  const diag = computeDiagnosis(state.answers, state.results);
  const link = whatsappLink(CONFIG.cta.whatsapp, buildWhatsappText({ answers: state.answers, results: state.results, diagnosis: diag, brand: CONFIG.brand.name }));
  if (link) options.push({ value: 'specialist', label: MESSAGES.finalOptions.specialist, href: link });
  while (options.length) {
    const choice = await chat.choose(options, { id: '__final', label: 'Próximo passo' });
    const picked = options.splice(options.findIndex(o => o.value === choice), 1)[0];
    chat.addUserBubble('__final', picked.label, '', { editable: false });
    if (choice === 'diagnosis') {
      if (isMobile()) setPane('report');
      requestAnimationFrame(() => report.scrollToDiagnosis());
      await chat.say([MESSAGES.afterDiagnosis]);
    } else {
      track('rumo_cta_click', { origem: 'chat' });
      await chat.say([MESSAGES.afterSpecialist], { link });
    }
  }
}

// ── Edição pelo lápis ───────────────────────────────────────────
function editFrom(qId) {
  if (!canEdit(state)) return;
  runId++;
  chat.truncateFrom(qId);
  const idx = QUESTIONS.findIndex(q => q.id === qId);
  for (const q of QUESTIONS.slice(idx)) {
    if (q.id in state.answers) {
      state.memo[q.id] = state.answers[q.id];
      delete state.answers[q.id];
      if (FIELD_OF[q.id]) report.setField(FIELD_OF[q.id], '—');
    }
  }
  state.results = computeResults(state.answers);
  state.badges = unlockedBadges(state.answers, state.results);
  report.update(state.results, state.badges);
  if (state.stage !== 'flow') { setStage('flow'); report.resetPath(); report.lockReport(); report.stopAnalysis(); report.clearTab(); setStatus('online'); }
  updateProgress();
  run();
}

// ── Início ──────────────────────────────────────────────────────
const FLOW_PATH = '/avaliacao';

async function start() {
  body.dataset.view = 'flow';
  // Tela própria da ferramenta: muda o endereço (mantendo as UTMs) para o voltar do navegador levar à landing.
  if (location.pathname !== FLOW_PATH) history.pushState({ view: 'flow' }, '', FLOW_PATH + location.search);
  window.scrollTo({ top: 0 });
  track('rumo_start');
  report.update(state.results, state.badges);
  updateProgress();
  const my = runId;
  chat.system('Hoje');
  chat.system('🔒 Suas respostas ficam só neste aparelho até você enviar o seu contato, no fim.', 'notice');
  try {
    await chat.say(MESSAGES.intro);
  } catch (err) {
    if (!(err instanceof Cancelled)) throw err;
    return;
  }
  if (my === runId) run();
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
