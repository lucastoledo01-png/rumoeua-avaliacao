// Painel do relatório: campos, radar SVG, cards de visto, badges, toasts, "Seu caminho" e diagnóstico.
import { VISAS, BADGES, NOT_APPLICABLE, PENDING } from './results.js';
import { escapeHtml } from './text.js';
import { pickToastPosition } from './layout.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SEAL_HEX = {
  'Perfil Forte': '#4FD69C',
  'Perfil Moderado': '#7CC4FF',
  'Perfil em Desenvolvimento': '#F4B740',
  'Perfil Incompatível': '#F0605D',
  [NOT_APPLICABLE]: '#7189AB',
  [PENDING]: '#7189AB',
};
const SHORT = { 'EB-2 NIW': 'NIW', 'Family Based': 'Family' };
const GROUPS = [
  { id: 'greencard', title: 'Green Card' },
  { id: 'nonimmigrant', title: 'Não imigratórios' },
];
const EMPTY_TEXT = {
  fortes: 'Ainda sem pontos fortes marcados.',
  lacunas: 'Nenhuma lacuna relevante para o seu caminho.',
  podeObter: 'Nada pendente por aqui.',
  alertas: 'Nenhum alerta para o seu perfil.',
};
const TOAST_MS = 5000;
const MAX_TOASTS = 3;

const isMobile = () => window.matchMedia('(max-width: 880px)').matches;

function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function restartAnimation(node, className, ms) {
  node.classList.remove(className);
  void node.offsetWidth; // reinicia a animação CSS
  node.classList.add(className);
  clearTimeout(node._animTimer);
  node._animTimer = setTimeout(() => node.classList.remove(className), ms);
}

export function createReport(root) {
  const $ = sel => root.querySelector(sel);
  const fields = $('#report-fields');
  const pathCard = $('#path-card');
  const radar = $('#radar');
  const cardsRoot = $('#visa-cards');
  const badgeGrid = $('#badge-grid');
  const badgeCount = $('#badge-count');
  const diagSection = $('#diagnosis').closest('.report__section');
  const toastsRoot = document.getElementById('toasts');
  const tabBadge = document.getElementById('tab-badge');
  const reportTab = document.querySelector('[data-pane-tab="report"]');

  // ── Radar ─────────────────────────────────────────────────────
  const CX = 250, CY = 236, R = 150, N = VISAS.length;
  const angle = i => ((-90 + (i * 360) / N) * Math.PI) / 180;
  const point = (i, r) => [CX + r * Math.cos(angle(i)), CY + r * Math.sin(angle(i))];
  const ring = f => VISAS.map((_, i) => point(i, R * f).map(n => n.toFixed(1)).join(',')).join(' ');

  const gGrid = svg('g');
  [0.25, 0.5, 0.75, 1].forEach(f => gGrid.append(svg('polygon', { class: 'grid', points: ring(f) })));
  VISAS.forEach((_, i) => {
    const [x, y] = point(i, R);
    gGrid.append(svg('line', { class: 'axis', x1: CX, y1: CY, x2: x.toFixed(1), y2: y.toFixed(1) }));
  });
  const area = svg('polygon', { class: 'area', points: ring(0) });
  const dots = VISAS.map(() => svg('circle', { class: 'pt', r: 6, cx: CX, cy: CY, fill: SEAL_HEX[NOT_APPLICABLE] }));
  // Rótulo de cada eixo: nome do visto + nota logo abaixo.
  const gLabels = svg('g');
  const scoreLabels = VISAS.map((v, i) => {
    const [x, y] = point(i, R + 26);
    const anchor = Math.abs(x - CX) < 8 ? 'middle' : x > CX ? 'start' : 'end';
    const base = y < CY - R * 0.6 ? y - 14 : y > CY + R * 0.6 ? y + 10 : y - 4;
    const name = svg('text', { class: 'lbl', x: x.toFixed(1), y: base.toFixed(1), 'text-anchor': anchor });
    name.textContent = SHORT[v.visto] ?? v.visto;
    const score = svg('text', { class: 'lbl-score', x: x.toFixed(1), y: (base + 17).toFixed(1), 'text-anchor': anchor });
    score.textContent = '0';
    gLabels.append(name, score);
    return score;
  });
  radar.replaceChildren(gGrid, area, ...dots, gLabels);

  function drawRadar(visas) {
    const pts = visas.map((v, i) => point(i, (R * v.score) / 100));
    area.setAttribute('points', pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' '));
    visas.forEach((v, i) => {
      dots[i].setAttribute('cx', pts[i][0].toFixed(1));
      dots[i].setAttribute('cy', pts[i][1].toFixed(1));
      dots[i].setAttribute('fill', SEAL_HEX[v.label] ?? SEAL_HEX[NOT_APPLICABLE]);
      scoreLabels[i].textContent = v.applicable ? String(v.score) : '—';
    });
    const desc = visas.map(v => `${v.visto} ${v.applicable ? v.score : v.pending ? 'aguardando respostas' : 'não se aplica'}`).join(', ');
    radar.setAttribute('aria-label', `Radar de compatibilidade: ${desc}`);
  }

  // ── Cards de visto ────────────────────────────────────────────
  const cards = {};
  cardsRoot.replaceChildren(...GROUPS.map(g => {
    const group = document.createElement('div');
    group.className = 'visa-group';
    group.innerHTML = `<h4 class="visa-group__title">${g.title}</h4>`;
    for (const v of VISAS.filter(x => x.group === g.id)) {
      const card = document.createElement('article');
      card.className = 'visa-card';
      card.dataset.visto = v.visto;
      card.innerHTML =
        `<span class="visa-card__name">${escapeHtml(v.visto)}</span>` +
        `<span class="visa-card__score">0</span>` +
        `<span class="visa-card__bar"><span class="visa-card__fill"></span></span>` +
        `<span class="visa-card__seal">—</span>`;
      cards[v.visto] = card;
      group.append(card);
    }
    return group;
  }));

  function drawCards(visas) {
    for (const v of visas) {
      const card = cards[v.visto];
      card.dataset.seal = v.label;
      card.dataset.applicable = String(v.applicable);
      card.querySelector('.visa-card__score').textContent = v.applicable ? String(v.score) : '—';
      card.querySelector('.visa-card__fill').style.width = `${v.score}%`;
      card.querySelector('.visa-card__seal').textContent = v.label;
      card.setAttribute('aria-label', `${v.visto}: ${v.applicable ? `${v.score} pontos, ${v.label}` : v.label}`);
    }
  }

  // ── Badges ────────────────────────────────────────────────────
  const tiles = {};
  badgeGrid.replaceChildren(...BADGES.map(b => {
    const li = document.createElement('li');
    li.className = 'badge';
    li.tabIndex = 0;
    li.dataset.badge = b.id;
    li.innerHTML =
      `<span aria-hidden="true">${b.icon}</span>` +
      `<span class="badge__tip" role="tooltip"><strong>${escapeHtml(b.name)}</strong>${escapeHtml(b.blurb)}</span>`;
    li.setAttribute('aria-label', `${b.name}, bloqueada. ${b.blurb}`);
    const align = () => alignTip(li);
    li.addEventListener('mouseenter', align);
    li.addEventListener('focus', align);
    tiles[b.id] = li;
    return li;
  }));

  // A dica tem até 200px: perto da borda da grade, alinha pela borda em vez do centro.
  function alignTip(li) {
    const g = badgeGrid.getBoundingClientRect();
    const r = li.getBoundingClientRect();
    const center = r.left + r.width / 2;
    li.dataset.tipAlign = center < g.left + 100 ? 'start' : center > g.right - 100 ? 'end' : 'center';
  }

  function drawBadges(unlocked) {
    const set = new Set(unlocked);
    for (const b of BADGES) {
      const on = set.has(b.id);
      tiles[b.id].classList.toggle('is-unlocked', on);
      tiles[b.id].setAttribute('aria-label', `${b.name}, ${on ? 'conquistada' : 'bloqueada'}. ${b.blurb}`);
    }
    badgeCount.textContent = `${set.size} / ${BADGES.length}`;
  }

  // ── Toasts em fila ────────────────────────────────────────────
  const queue = [];
  let showing = 0;
  function pumpToasts() {
    while (showing < MAX_TOASTS && queue.length) {
      const b = queue.shift();
      showing++;
      const toast = document.createElement('div');
      toast.className = 'toast';
      toast.innerHTML =
        `<span class="toast__icon" aria-hidden="true">${b.icon}</span>` +
        `<span><span class="toast__kicker">Conquista desbloqueada</span><br><span class="toast__name">${escapeHtml(b.name)}</span></span>`;
      toastsRoot.append(toast);
      placeToasts();
      setTimeout(() => {
        toast.classList.add('is-leaving');
        const done = () => { toast.remove(); showing--; pumpToasts(); };
        toast.addEventListener('animationend', done, { once: true });
        setTimeout(() => { if (toast.isConnected) done(); }, 400);
      }, TOAST_MS);
    }
  }

  // Os toasts nunca ficam por cima das opções da pergunta aberta (nem do card de lead):
  // mede as duas posições possíveis (pé/topo) e fica na que não cobre.
  function visibleRect(el) {
    if (!el?.offsetParent) return null;
    const r = el.getBoundingClientRect();
    const top = Math.max(r.top, 0);
    const bottom = Math.min(r.bottom, window.innerHeight);
    return bottom > top ? { left: r.left, right: r.right, top, bottom } : null;
  }
  function placeToasts() {
    if (!toastsRoot.childElementCount) return;
    const target = document.querySelector('#chat .answer') ?? document.querySelector('#chat [data-lead-card] form');
    const measure = pos => { toastsRoot.dataset.pos = pos; return toastsRoot.getBoundingClientRect(); };
    const candidates = { top: measure('top'), bottom: measure('bottom') };
    // Celular: o padrão é o topo (logo abaixo do cabeçalho); desktop: canto de baixo.
    toastsRoot.dataset.pos = pickToastPosition(visibleRect(target), candidates, isMobile() ? 'top' : 'bottom');
  }
  let placeFrame = 0;
  const schedulePlace = () => {
    if (placeFrame || !toastsRoot.childElementCount) return;
    placeFrame = requestAnimationFrame(() => { placeFrame = 0; placeToasts(); });
  };
  window.addEventListener('scroll', schedulePlace, { passive: true });
  window.addEventListener('resize', schedulePlace);
  const chatList = document.getElementById('chat');
  if (chatList) new MutationObserver(schedulePlace).observe(chatList, { childList: true, subtree: true });

  // ── Aba Resultado (celular) ───────────────────────────────────
  let tabCount = 0;
  function bumpTab(n = 1) {
    if (!isMobile() || document.body.dataset.pane === 'report') return;
    tabCount += n;
    tabBadge.textContent = String(tabCount);
    tabBadge.hidden = false;
  }
  function clearTab() {
    tabCount = 0;
    tabBadge.hidden = true;
    reportTab?.classList.remove('is-pulse');
  }

  // ── "Seu caminho" ─────────────────────────────────────────────
  const pathTitle = pathCard.querySelector('.path-card__title');
  const pathVisa = pathCard.querySelector('.path-card__visa');
  const pathSeal = pathCard.querySelector('.path-card__seal');

  function revealPath(top) {
    pathCard.dataset.state = 'revealed';
    if (top) {
      pathTitle.textContent = top.visto;
      pathVisa.textContent = top.title;
      pathSeal.textContent = top.label;
      pathSeal.dataset.seal = top.label;
      pathSeal.hidden = false;
    } else {
      pathTitle.textContent = 'Caminho em construção';
      pathVisa.textContent = 'Nenhum visto está compatível hoje. O diagnóstico mostra o que dá para construir.';
      pathSeal.hidden = true;
    }
    restartAnimation(pathCard, 'is-reveal', 650);
    bumpTab(1);
  }

  function resetPath() {
    pathCard.dataset.state = 'hidden';
    pathTitle.textContent = '???';
    pathVisa.textContent = 'Aparece no fim da conversa';
    pathSeal.hidden = true;
  }

  // ── Diagnóstico ───────────────────────────────────────────────
  const QUAD = { fortes: '.quad--fortes', lacunas: '.quad--lacunas', podeObter: '.quad--pode', alertas: '.quad--alertas' };
  function setDiagnosis(diag) {
    for (const [key, sel] of Object.entries(QUAD)) {
      const ul = root.querySelector(`${sel} ul`);
      const items = diag[key] ?? [];
      ul.innerHTML = items.length
        ? items.map(t => `<li>${escapeHtml(t)}</li>`).join('')
        : `<li class="is-empty">${EMPTY_TEXT[key]}</li>`;
    }
  }

  return {
    setField(name, text) {
      const field = fields.querySelector(`[data-field="${name}"]`);
      if (!field) return;
      field.querySelector('dd').textContent = text || '—';
      if (text && text !== '—') restartAnimation(field, 'is-flash', 760);
    },
    update(results, badgesUnlocked = []) {
      drawRadar(results.visas);
      drawCards(results.visas);
      drawBadges(badgesUnlocked);
    },
    showDelta(visto, delta) {
      const card = cards[visto];
      if (!card || delta <= 0) return;
      const chip = document.createElement('span');
      chip.className = 'delta-chip';
      chip.textContent = `+${delta}`;
      chip.addEventListener('animationend', () => chip.remove());
      setTimeout(() => chip.remove(), 2600);
      card.append(chip);
    },
    unlockBadge(id) {
      const b = BADGES.find(x => x.id === id);
      if (!b) return;
      tiles[id].classList.add('is-unlocked');
      restartAnimation(tiles[id], 'is-new', 760);
      queue.push(b);
      pumpToasts();
    },
    revealPath,
    resetPath,
    setDiagnosis,
    unlockDiagnosis() {
      diagSection.removeAttribute('data-locked');
      bumpTab(1);
    },
    onboarding() {
      if (isMobile()) reportTab?.classList.add('is-pulse');
      else restartAnimation(fields.querySelector('[data-field="nome"]'), 'is-pulse', 3100);
    },
    bumpTab,
    clearTab,
    endNudge() { reportTab?.classList.remove('is-pulse'); },
  };
}
