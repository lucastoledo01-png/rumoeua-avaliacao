// Liga tudo: estado da avaliação, laço de perguntas, relatório, lead e analytics.
import { CONFIG } from './config.js';
import { BLOCKS, QUESTIONS, MESSAGES } from './script.js';
import { visibleQuestions, buildProfile } from './mapping.js';
import { computeResults, scoreDeltas, unlockedBadges, computeDiagnosis } from './results.js';
import { firstName, cleanName } from './text.js';
import { createChat, Cancelled } from './chat.js';
import { createReport } from './report.js';
import { appendLeadCard } from './lead.js';
import { canEdit, afterMessages } from './flow.js';
import { track } from './analytics.js';

const $ = sel => document.querySelector(sel);
const body = document.body;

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
  vars: () => ({ nome: firstName(state.answers.nome ?? state.memo.nome ?? '') }),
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
}

function setPane(pane) {
  body.dataset.pane = pane;
  if (pane === 'report') {
    state.reportSeen = true;
    report.clearTab();
    window.scrollTo({ top: 0 });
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
  chat.showChips(deltas.map(d => `+${d.delta} ${shortName(d.visto)}`));
  deltas.forEach(d => report.showDelta(d.visto, d.delta));

  // 4. toasts das badges novas
  fresh.forEach(id => report.unlockBadge(id));
  if (deltas.length || fresh.length || FIELD_OF[q.id]) report.bumpTab(fresh.length + deltas.length || 1);

  updateProgress();

  // 6. analytics (antes das mensagens, que podem ser canceladas por uma edição)
  track('rumo_step', { index, question_id: q.id, block: q.block });
  fresh.forEach(id => track('rumo_badge', { badge_id: id }));

  // 5. mensagens: depois da pergunta, dinâmicas e fim de bloco
  const msgs = [...afterMessages(MESSAGES, q.id, state.reportSeen)];
  await chat.say(msgs);
  if (msgs.some(m => m.includes('data-onboarding'))) report.onboarding();
  await sayDynamic();
  const visible = visibleQuestions(state.answers);
  const blockQs = visible.filter(x => x.block === q.block);
  if (blockQs[blockQs.length - 1]?.id === q.id && blockQs.every(x => x.id in state.answers)) {
    const n = BLOCKS.findIndex(b => b.id === q.block) + 1;
    chat.system(`Bloco ${n} de ${BLOCKS.length} concluído`);
    await chat.say([MESSAGES.blockDone[q.block]]);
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
  await once('strongVisa', Boolean(strong), { visto: strong?.visto ?? '' });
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
  setStage('reveal');
  report.endNudge(); // perguntas acabaram: o empurrão para o relatório não faz mais sentido
  report.revealPath(state.results.top);
  track('rumo_path_reveal', { visto: state.results.top?.visto ?? null, label: state.results.top?.label ?? null });
  await chat.say(MESSAGES.beforeLead);
  if (my !== runId) return;
  onFinish();
}

// ── Lead ────────────────────────────────────────────────────────
function onFinish() {
  setStage('lead');
  setProgress(92);
  appendLeadCard($('#chat'), { onSubmit: submitLead });
}

function utmParams() {
  return Object.fromEntries([...new URLSearchParams(location.search)].filter(([k]) => k.startsWith('utm_')));
}

function buildPayload(contact) {
  const { visas, top } = state.results;
  return {
    lead: { nome: cleanName(state.answers.nome), email: contact.email, whatsapp: contact.whatsapp },
    answers: visibleQuestions(state.answers).filter(q => q.id in state.answers).map(q => ({ id: q.id, value: state.answers[q.id] })),
    profile: buildProfile(state.answers),
    results: visas.map(({ visto, score, label, partner, applicable }) => ({ visto, score, label, partner, applicable })),
    top: top ? { visto: top.visto, label: top.label, partner: top.partner } : null,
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

async function submitLead(contact) {
  // Enquanto envia, o lápis fica bloqueado: o lead salvo tem que bater com a tela final.
  setSending(true);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch('/api/lead', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(buildPayload(contact)),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `http_${res.status}`);
  } finally {
    clearTimeout(timer);
    setSending(false);
  }
  // Só chega aqui com { ok: true }: libera o diagnóstico.
  unlockAfterLead();
}

async function unlockAfterLead() {
  const { top } = state.results;
  runId++;
  setStage('done');
  setProgress(100);
  report.setDiagnosis(computeDiagnosis(state.answers, state.results));
  report.unlockDiagnosis();
  track('rumo_lead_submit', { visto: top?.visto ?? null, label: top?.label ?? null, partner: top?.partner ?? null });
  try {
    await chat.say(MESSAGES.afterLead);
  } catch (err) {
    if (!(err instanceof Cancelled)) throw err;
  }
  if (CONFIG.cta.whatsapp) {
    const li = document.createElement('li');
    li.className = 'cta-row';
    const a = document.createElement('a');
    a.className = 'btn btn--primary btn--lg';
    const text = top ? `Olá! Fiz a avaliação da ${CONFIG.brand.name} e o meu caminho foi ${top.visto}.` : `Olá! Fiz a avaliação da ${CONFIG.brand.name}.`;
    a.href = `https://wa.me/${CONFIG.cta.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = 'Falar com um especialista';
    a.addEventListener('click', () => track('rumo_cta_click'));
    li.append(a);
    chat.append(li);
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
  if (state.stage !== 'flow') { setStage('flow'); report.resetPath(); }
  updateProgress();
  run();
}

// ── Início ──────────────────────────────────────────────────────
async function start() {
  body.dataset.view = 'flow';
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
  $('[data-action="start"]').addEventListener('click', start, { once: true });
}

initStatic();
