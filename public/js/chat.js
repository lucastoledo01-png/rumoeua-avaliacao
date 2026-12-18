// Motor do chat: ritmo de "digitando…", avatar flutuante, perguntas, edição pelo lápis.
// Toda operação assíncrona pode ser cancelada por truncateFrom(): as promessas pendentes
// rejeitam com Cancelled e quem chamou (app.js) simplesmente para.
import { interpolate, escapeHtml, cleanName } from './text.js';

export class Cancelled extends Error {
  constructor() { super('cancelled'); this.name = 'Cancelled'; }
}

const prefersReduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const timing = () => (prefersReduced()
  ? { pause: 120, typing: 280, question: 400 }
  : { pause: 500, typing: 900, question: 1200 });
const ADVANCE_MS = 380;

const wait = ms => new Promise(r => setTimeout(r, ms));
const clock = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const TICKS = '<svg class="bubble__ticks" viewBox="0 0 16 11" aria-hidden="true"><path fill="currentColor" d="M11.07.65a.6.6 0 0 1 .1.84L5.9 8.2a.6.6 0 0 1-.9.05L2.03 5.27a.6.6 0 1 1 .85-.85l2.5 2.5L10.23.75a.6.6 0 0 1 .84-.1zm3.9 0a.6.6 0 0 1 .1.84L9.8 8.2a.6.6 0 0 1-.92.04l-.7-.73.84-.86.27.28L14.13.75a.6.6 0 0 1 .84-.1z"/></svg>';
const meta = (extra = '') => `<span class="bubble__meta">${clock()}${extra}</span>`;

function el(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

export function createChat({ root, avatar, guideName = 'Lucas', vars = () => ({}), onEdit = () => {}, onTyping = () => {} }) {
  const pane = root.parentElement;
  let epoch = 0;
  let pending = null;     // { reject, cleanup } da pergunta aberta
  let lastGuideBubble = null;

  const check = my => { if (my !== epoch) throw new Cancelled(); };

  // ── Avatar ────────────────────────────────────────────────────
  function placeAvatar() {
    if (!avatar || !lastGuideBubble?.isConnected) return;
    if (!lastGuideBubble.offsetHeight) return; // painel oculto (aba Resultado no celular)
    // offsetTop ignora o translateY da animação de entrada. Soma até o .chat-pane, porque a
    // animação pode tornar o <li> o offsetParent da bolha.
    let top = 0;
    for (let n = lastGuideBubble; n && n !== pane; n = n.offsetParent) top += n.offsetTop;
    const y = Math.max(0, top + lastGuideBubble.offsetHeight - avatar.offsetHeight);
    avatar.style.setProperty('--avatar-y', `${y}px`);
  }
  function moveAvatar(bubble) {
    lastGuideBubble = bubble;
    if (avatar) avatar.hidden = false;
    placeAvatar();
  }
  if ('ResizeObserver' in window) new ResizeObserver(placeAvatar).observe(root);

  // ── Rolagem ───────────────────────────────────────────────────
  function stickyTop() {
    const bar = document.querySelector('.topbar');
    const tabs = document.getElementById('tabs');
    const tabsH = tabs && getComputedStyle(tabs).display !== 'none' ? tabs.offsetHeight : 0;
    return (bar?.offsetHeight ?? 0) + tabsH;
  }
  function reveal(node, { instant = false } = {}) {
    if (!node?.isConnected || !node.offsetParent) return;
    const r = node.getBoundingClientRect();
    const top = stickyTop() + 8;
    const bottom = window.innerHeight - 16;
    let dy = 0;
    if (r.bottom > bottom) dy = r.bottom - bottom;
    if (r.top - dy < top) dy = r.top - top;
    if (Math.abs(dy) > 1) window.scrollBy({ top: dy, behavior: instant || prefersReduced() ? 'auto' : 'smooth' });
  }

  // ── Mensagens do guia ─────────────────────────────────────────
  function addTyping() {
    const li = el('li', 'msg msg--guide msg--typing');
    const bubble = el('div', 'bubble typing',
      `<span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span>` +
      `<span class="sr-only">${escapeHtml(guideName)} está digitando</span>`);
    li.append(bubble);
    root.append(li);
    moveAvatar(bubble);
    reveal(li);
    return li;
  }

  async function typeFor(ms, my) {
    const typing = addTyping();
    onTyping(true);
    try {
      await wait(ms);
      check(my);
    } finally {
      typing.remove();
      onTyping(false);
    }
  }

  // variant: '' (fala comum), 'fact' (cartão de fato) ou 'alert' (aviso).
  async function say(htmls, extra = {}, { variant = '', icon = '' } = {}) {
    const my = epoch;
    const t = timing();
    for (const html of htmls) {
      await wait(t.pause);
      check(my);
      await typeFor(t.typing, my);
      const li = el('li', 'msg msg--guide');
      const ico = icon ? `<span class="bubble__icon" aria-hidden="true">${icon}</span>` : '';
      const bubble = el('div', `bubble${variant ? ` bubble--${variant}` : ''}`, ico + interpolate(html, { ...vars(), ...extra }) + meta());
      li.append(bubble);
      root.append(li);
      moveAvatar(bubble);
      reveal(li);
    }
  }

  // ── Perguntas ─────────────────────────────────────────────────
  // Sem q.prompt, a pergunta já foi dita antes (fluxo do VisaMatch): só abre a resposta.
  async function ask(q, prev) {
    const my = epoch;
    if (q.prompt) await typeFor(timing().question, my);
    check(my);

    const li = el('li', `msg msg--guide msg--question${q.prompt ? '' : ' msg--answer-only'}`);
    li.dataset.q = q.id;
    const answer = el('div', 'answer');
    answer.setAttribute('role', 'group');
    answer.setAttribute('aria-label', q.title || 'Sua resposta');
    if (q.prompt) {
      const bubble = el('div', 'bubble', interpolate(q.prompt, vars()) + meta());
      li.append(bubble);
      moveAvatar(bubble);
    }
    li.append(answer);
    root.append(li);

    return new Promise((resolve, reject) => {
      let timer = null;
      let done = false;
      const onKey = e => {
        if (done || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.target.closest?.('input, textarea, select')) return;
        if (!/^[1-9]$/.test(e.key)) return;
        const btn = answer.querySelectorAll('.option')[Number(e.key) - 1];
        if (btn) { e.preventDefault(); btn.click(); btn.focus({ preventScroll: true }); }
      };
      const cleanup = () => {
        done = true;
        clearTimeout(timer);
        document.removeEventListener('keydown', onKey);
      };
      const submit = value => {
        if (done) return;
        cleanup();
        pending = null;
        answer.setAttribute('aria-disabled', 'true');
        answer.remove();
        if (!q.prompt) li.remove(); // só tinha a resposta: não deixa item vazio na conversa
        resolve(value);
      };
      pending = { reject, cleanup };
      document.addEventListener('keydown', onKey);

      let focusTarget;
      if (q.type === 'text') focusTarget = buildText(q, prev, answer, submit);
      else if (q.type === 'masked') focusTarget = buildMasked(q, answer, submit);
      else if (q.type === 'multi') focusTarget = buildMulti(q, prev, answer, submit);
      else focusTarget = buildSingle(q, prev, answer, value => {
        clearTimeout(timer);
        timer = setTimeout(() => submit(value), ADVANCE_MS);
      });

      focusTarget?.focus({ preventScroll: true });
      reveal(li);
    });
  }

  // Sem número na tela (igual ao WhatsApp, em todas as perguntas). As teclas 1 a 9
  // continuam escolhendo a opção no computador.
  function optionButton(o, i, multi) {
    const btn = el('button', `option${multi ? ' option--multi' : ''}`,
      `<span class="option__label">${escapeHtml(o.label)}</span>` +
      (multi ? '<span class="option__check" aria-hidden="true">✓</span>' : ''));
    btn.type = 'button';
    btn.dataset.value = o.value;
    btn.setAttribute('aria-pressed', 'false');
    return btn;
  }

  function buildSingle(q, prev, answer, choose) {
    const wrap = el('div', `options${q.layout === 'grid' ? ' options--grid' : ''}`);
    const buttons = q.options.map((o, i) => {
      const btn = optionButton(o, i, false);
      if (o.value === prev) btn.setAttribute('aria-pressed', 'true');
      btn.addEventListener('click', () => {
        buttons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
        choose(o.value);
      });
      return btn;
    });
    wrap.append(...buttons);
    answer.append(wrap);
    return buttons.find(b => b.getAttribute('aria-pressed') === 'true') ?? buttons[0];
  }

  function buildMulti(q, prev, answer, submit) {
    const selected = new Set(Array.isArray(prev) ? prev : []);
    const wrap = el('div', 'options');
    const cont = el('button', 'btn btn--primary answer__continue', 'Continuar');
    cont.type = 'button';
    const buttons = q.options.map((o, i) => {
      const btn = optionButton(o, i, true);
      btn.addEventListener('click', () => {
        if (selected.has(o.value)) selected.delete(o.value);
        else {
          // "Nenhum" é exclusivo: marcar ele limpa os outros, e vice-versa.
          if (o.exclusive) selected.clear();
          else q.options.filter(x => x.exclusive).forEach(x => selected.delete(x.value));
          selected.add(o.value);
        }
        sync();
      });
      return btn;
    });
    const sync = () => {
      buttons.forEach(b => b.setAttribute('aria-pressed', String(selected.has(b.dataset.value))));
      cont.disabled = !q.allowEmpty && selected.size === 0;
    };
    cont.addEventListener('click', () => {
      if (selected.size || q.allowEmpty) submit(q.options.map(o => o.value).filter(v => selected.has(v)));
    });
    wrap.append(...buttons);
    answer.append(wrap, cont);
    sync();
    return buttons[0];
  }

  const SEND_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.4l17.45-7.48a1 1 0 0 0 0-1.84L3.4 3.6a.99.99 0 0 0-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z"/></svg>';
  function sendButton() {
    const cont = el('button', 'send-btn', SEND_SVG);
    cont.type = 'button';
    cont.setAttribute('aria-label', 'Enviar');
    return cont;
  }

  // q.free: texto livre (só tira os espaços das pontas, sem limite curto), como o
  // waitInput do VisaMatch. Sem q.free: nome curto, com cleanName (60 caracteres).
  // q.shortcut: botão ao lado do campo; tocar nele responde { shortcut: true }.
  function buildText(q, prev, answer, submit) {
    const row = el('div', 'text-answer');
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = q.maxLength ?? (q.free ? 2000 : 60);
    input.placeholder = q.placeholder ?? '';
    input.autocomplete = q.autocomplete ?? (q.id === 'nome' ? 'given-name' : 'off');
    if (q.autocapitalize) input.setAttribute('autocapitalize', q.autocapitalize);
    input.setAttribute('aria-label', q.title || 'Sua resposta');
    input.enterKeyHint = 'send';
    if (typeof prev === 'string') input.value = prev;
    const cont = sendButton();
    const clean = v => (q.free ? String(v).trim() : cleanName(v));
    const valid = () => clean(input.value).length >= (q.minLength ?? 1);
    const sync = () => { cont.disabled = !valid(); };
    const go = () => { if (valid()) submit(clean(input.value)); };
    input.addEventListener('input', sync);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    cont.addEventListener('click', go);
    row.append(input, cont);
    answer.append(row);
    if (q.shortcut) {
      const wrap = el('div', 'options answer__shortcut');
      const btn = el('button', 'option', `<span class="option__label">${escapeHtml(q.shortcut)}</span>`);
      btn.type = 'button';
      btn.addEventListener('click', () => submit({ shortcut: true }));
      wrap.append(btn);
      answer.append(wrap);
    }
    sync();
    return input;
  }

  // Campo com máscara de data (MM/AAAA ou DD/MM/AAAA). q.mask: 'mm/aaaa' | 'dd/mm/aaaa';
  // q.validate(v) devolve null ou a mensagem de erro; q.current: botão "Atual" (vale 'atual').
  function buildMasked(q, answer, submit) {
    const row = el('div', 'text-answer');
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    const longa = q.mask === 'dd/mm/aaaa';
    input.maxLength = longa ? 10 : 7;
    input.placeholder = longa ? 'DD/MM/AAAA' : 'MM/AAAA';
    input.setAttribute('aria-label', q.title || input.placeholder);
    input.enterKeyHint = 'send';
    const hint = el('p', 'answer__error');
    hint.setAttribute('role', 'alert');
    const cont = sendButton();
    const format = raw => {
      let v = raw.replace(/\D/g, '');
      if (longa) {
        v = v.slice(0, 8);
        if (v.length > 4) return `${v.slice(0, 2)}/${v.slice(2, 4)}/${v.slice(4)}`;
        if (v.length > 2) return `${v.slice(0, 2)}/${v.slice(2)}`;
        return v;
      }
      v = v.slice(0, 6);
      return v.length > 2 ? `${v.slice(0, 2)}/${v.slice(2)}` : v;
    };
    const complete = v => v.length === (longa ? 10 : 7);
    const sync = () => {
      const v = input.value;
      const err = complete(v) ? q.validate?.(v) : null;
      cont.disabled = !complete(v) || Boolean(err);
      hint.textContent = err ?? '';
      input.toggleAttribute('aria-invalid', Boolean(err));
    };
    const go = () => {
      const v = input.value;
      if (!complete(v)) return;
      const err = q.validate?.(v);
      if (err) { hint.textContent = err; return; }
      submit(v);
    };
    input.addEventListener('input', () => { input.value = format(input.value); sync(); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    cont.addEventListener('click', go);
    row.append(input);
    if (q.current) {
      const now = el('button', 'option option--inline', '<span class="option__label">Atual</span>');
      now.type = 'button';
      now.addEventListener('click', () => submit('atual'));
      row.append(now);
    }
    row.append(cont);
    answer.append(row, hint);
    sync();
    return input;
  }

  // ── Resposta do usuário ───────────────────────────────────────
  function addUserBubble(qId, label, title = '', { editable = true } = {}) {
    const li = el('li', 'msg msg--user');
    li.dataset.answer = qId;
    const chips = el('div', 'chips');
    const row = el('div', 'bubble-row');
    if (editable) {
      const edit = el('button', 'edit-btn', '<span aria-hidden="true">✎</span>');
      edit.type = 'button';
      edit.setAttribute('aria-label', `Editar resposta${title ? `: ${title}` : ''}`);
      edit.title = 'Editar resposta';
      edit.addEventListener('click', () => onEdit(qId));
      row.append(edit);
    }
    row.append(el('div', 'bubble', escapeHtml(label) + meta(TICKS)));
    li.append(chips, row);
    root.append(li);
    reveal(li);
    return li;
  }

  function showChips(texts) {
    const all = root.querySelectorAll('.msg--user .chips');
    const holder = all[all.length - 1];
    if (!holder || !texts.length) return;
    for (const text of texts) {
      const chip = el('span', 'delta-chip');
      chip.textContent = text;
      chip.addEventListener('animationend', () => chip.remove());
      setTimeout(() => chip.remove(), 2600);
      holder.append(chip);
    }
  }

  // ── Cancelar / editar ─────────────────────────────────────────
  function cancel() {
    epoch++;
    if (pending) {
      const { reject, cleanup } = pending;
      pending = null;
      cleanup();
      reject(new Cancelled());
    }
  }

  function truncateFrom(qId) {
    cancel();
    const start = root.querySelector(`[data-q="${CSS.escape(qId)}"]`);
    for (let n = start; n;) { const next = n.nextElementSibling; n.remove(); n = next; }
    root.querySelectorAll('.msg--typing').forEach(n => n.remove());
    const bubbles = root.querySelectorAll('.msg--guide .bubble');
    lastGuideBubble = bubbles[bubbles.length - 1] ?? null;
    placeAvatar();
  }

  // Card de escolha sem pergunta (ex.: "Ver meu resultado", fim da conversa). A escolha
  // vira bolha da pessoa (quem chamou adiciona) e o card some. Opções com href viram
  // links: abrem no próprio toque, sem bloqueio de pop-up no iPhone.
  function choose(options, { id = 'choice', label = 'Escolha uma opção' } = {}) {
    const li = el('li', 'msg msg--guide msg--choice');
    li.dataset.q = id;
    const answer = el('div', 'answer');
    answer.setAttribute('role', 'group');
    answer.setAttribute('aria-label', label);
    const wrap = el('div', 'options');
    answer.append(wrap);
    li.append(answer);
    root.append(li);
    return new Promise((resolve, reject) => {
      let done = false;
      const submit = value => {
        if (done) return;
        done = true;
        pending = null;
        li.remove();
        resolve(value);
      };
      pending = { reject, cleanup: () => { done = true; } };
      const nodes = options.map(o => {
        const node = el(o.href ? 'a' : 'button', 'option option--cta', `<span class="option__label">${escapeHtml(o.label)}</span>`);
        if (o.href) { node.href = o.href; node.target = '_blank'; node.rel = 'noopener'; } else node.type = 'button';
        node.addEventListener('click', () => submit(o.value));
        return node;
      });
      wrap.append(...nodes);
      nodes[0]?.focus({ preventScroll: true });
      reveal(li);
    });
  }

  // Bolha de "análise": frases que trocam durante totalMs. Some no fim.
  async function analyze(phrases, totalMs) {
    const my = epoch;
    const li = el('li', 'msg msg--guide msg--analysis');
    const bubble = el('div', 'bubble analysis', '<span class="analysis__spinner" aria-hidden="true"></span><span class="analysis__text"></span>');
    li.append(bubble);
    root.append(li);
    moveAvatar(bubble);
    reveal(li);
    const text = bubble.querySelector('.analysis__text');
    const step = totalMs / phrases.length;
    try {
      for (const phrase of phrases) {
        text.textContent = phrase;
        await wait(step);
        check(my);
      }
    } finally {
      li.remove();
    }
  }

  // Aviso centralizado, sem "digitando…" (ex.: "Hoje", fim de bloco, privacidade).
  function system(text, variant = '') {
    const li = el('li', 'msg msg--system');
    const pill = el('span', `system-pill${variant ? ` system-pill--${variant}` : ''}`);
    pill.textContent = text;
    li.append(pill);
    root.append(li);
    reveal(li);
    return li;
  }

  function append(node) {
    root.append(node);
    reveal(node);
  }

  // Âncora invisível no começo de uma etapa: truncateFrom(id) apaga dela em diante.
  function marker(id) {
    const li = el('li', 'msg msg--marker');
    li.dataset.q = id;
    li.hidden = true;
    li.setAttribute('aria-hidden', 'true');
    root.append(li);
  }

  return { say, ask, choose, analyze, addUserBubble, truncateFrom, showChips, system, append, reveal, cancel, marker };
}
