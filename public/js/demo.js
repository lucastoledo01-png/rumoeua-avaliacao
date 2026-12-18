// Relatório de exemplo da landing: respostas fictícias passadas pelo MESMO cálculo da
// avaliação (computeResults, badges, diagnóstico), desenhadas com as classes do relatório
// real. Assim a vitrine nunca promete algo que a ferramenta não entrega.
import { VISAS, BADGES, computeResults, unlockedBadges, computeDiagnosis } from './results.js';
import { QUESTIONS } from './script.js';
import { escapeHtml as e } from './text.js';

export const DEMO_ANSWERS = {
  nome: 'Ana Ribeiro', objetivo: 'trabalhar', profissao: 'Engenheiro',
  formacao: 'Bacharelado/Licenciatura concluído há mais de 5 anos', area_formacao: 'direct',
  t_premios: 'B', t_assoc: 'C', t_midia: 'B', t_avaliador: 'B', t_contrib: 'A', t_lideranca: 'B', t_salario: 'C', t_artigos: 'D',
  c_cartas: 'consigo', c_pesquisa: 'consigo', c_palestras: 'sim', c_cursos: 'sim', c_licenca: 'sim', c_habilidades: ['diploma', 'dez_anos'],
  n_empresa: 'sim', n_posicao: 'Executivo / Gerente', n_um_ano: 'sim', n_funcionarios: 'Entre 11 e 50 funcionários', n_faturamento: 'Entre R$ 2 e 5 milhões/ano',
  n_tratado: 'nao', v_familia: 'nao', v_oferta: 'nao', v_fundos: 'Sim, mas prefiro parcelar',
};

// Perfis que se revezam no cartão do topo, cada um com um caminho diferente, para mais
// gente se ver na vitrine. Todos passam pelo mesmo cálculo da avaliação.
const SIMPLES = { formacao: 'Bacharelado/Licenciatura concluído há menos de 5 anos', t_premios: 'C', t_midia: 'C', t_avaliador: 'C', t_contrib: 'C', t_artigos: 'D', t_lideranca: 'C' };
const SEM_NIW = { c_cartas: 'nao', c_pesquisa: 'nao', c_palestras: 'nao', c_cursos: 'nao', c_licenca: 'nao', c_habilidades: [] };
export const DEMO_PROFILES = [
  { titulo: 'Perfil da Ana, engenheira', answers: DEMO_ANSWERS },
  { titulo: 'Perfil do Luiz, médico', answers: { ...DEMO_ANSWERS, ...SEM_NIW, nome: 'Luiz', profissao: 'Médico',
    formacao: 'Bacharelado/Licenciatura concluído há menos de 5 anos', t_premios: 'A', t_artigos: 'A', t_midia: 'A', t_avaliador: 'A',
    t_contrib: 'A', t_assoc: 'B', t_salario: 'B', t_lideranca: 'A', n_empresa: 'nao', v_fundos: 'Talvez, preciso entender melhor' } },
  { titulo: 'Perfil da Letícia, dentista', answers: { ...DEMO_ANSWERS, ...SEM_NIW, nome: 'Letícia', objetivo: 'familia', profissao: 'Dentista',
    formacao: 'Mestrado', v_familia: 'sim', t_premios: 'C', t_midia: 'D', t_avaliador: 'C', t_contrib: 'C', t_lideranca: 'C', t_artigos: 'C', n_empresa: 'nao' } },
  { titulo: 'Perfil do André, advogado', answers: { ...DEMO_ANSWERS, ...SEM_NIW, ...SIMPLES, nome: 'André', profissao: 'Advogado',
    n_empresa: 'nao', v_oferta: 'sim' } },
  { titulo: 'Perfil do Rafael, empreendedor', answers: { ...DEMO_ANSWERS, ...SEM_NIW, ...SIMPLES, nome: 'Rafael', objetivo: 'empreender',
    profissao: 'Gestão', n_posicao: 'Sócio / Acionista', n_tratado: 'sim', v_fundos: 'Sim, mas prefiro parcelar' } },
  { titulo: 'Perfil da Camila, investidora', answers: { ...DEMO_ANSWERS, ...SEM_NIW, ...SIMPLES, nome: 'Camila', objetivo: 'investir',
    profissao: 'Outra', n_empresa: 'nao', n_tratado: 'sim', v_fundos: 'Sim, tenho os fundos' } },
];

// Cores dos selos via CSS: o tema (claro ou escuro) decide o tom.
const SEAL_VAR = {
  'Perfil Forte': 'var(--seal-forte)', 'Perfil Moderado': 'var(--seal-moderado)', 'Perfil em Desenvolvimento': 'var(--seal-desenvolvimento)',
  'Perfil Incompatível': 'var(--seal-incompativel)', 'Não se aplica': 'var(--seal-na)',
};
const SHORT = { 'EB-2 NIW': 'NIW', };
const label = (id, v) => QUESTIONS.find(q => q.id === id)?.options?.find(o => o.value === v)?.label ?? v;

function radarSvg(visas) {
  const CX = 250, CY = 236, R = 150, N = visas.length;
  const ang = i => ((-90 + (i * 360) / N) * Math.PI) / 180;
  const pt = (i, r) => [CX + r * Math.cos(ang(i)), CY + r * Math.sin(ang(i))];
  const poly = f => visas.map((v, i) => pt(i, R * f(v)).map(n => n.toFixed(1)).join(',')).join(' ');
  const rings = [0.25, 0.5, 0.75, 1].map(k => `<polygon class="grid" points="${poly(() => k)}"/>`).join('');
  const axes = visas.map((_, i) => { const [x, y] = pt(i, R); return `<line class="axis" x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('');
  const dots = visas.map((v, i) => { const [x, y] = pt(i, R * v.score / 100); return `<circle class="pt" r="6" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" style="fill:${SEAL_VAR[v.label] ?? SEAL_VAR['Não se aplica']}"/>`; }).join('');
  const labels = visas.map((v, i) => {
    const [x, y] = pt(i, R + 26);
    const anchor = Math.abs(x - CX) < 8 ? 'middle' : x > CX ? 'start' : 'end';
    const base = y < CY - R * 0.6 ? y - 14 : y > CY + R * 0.6 ? y + 10 : y - 4;
    const color = v.applicable ? SEAL_VAR[v.label] : '';
    return `<text class="lbl" x="${x.toFixed(1)}" y="${base.toFixed(1)}" text-anchor="${anchor}">${e(SHORT[v.visto] ?? v.visto)}</text>` +
      `<text class="lbl-score" x="${x.toFixed(1)}" y="${(base + 17).toFixed(1)}" text-anchor="${anchor}"${color ? ` style="fill:${color}"` : ''}>${v.applicable && v.score > 0 ? v.score : '—'}</text>`;
  }).join('');
  const desc = visas.map(v => `${v.visto} ${v.applicable ? v.score : 'não se aplica'}`).join(', ');
  return `<svg class="radar" viewBox="0 0 500 460" role="img" aria-label="Radar de compatibilidade: ${e(desc)}"><g>${rings}${axes}</g><polygon class="area" points="${poly(v => v.score / 100)}"/>${dots}<g>${labels}</g></svg>`;
}

const note = text => `<p class="vf-note">${e(text)}</p>`;

export function renderDemo(root) {
  const a = DEMO_ANSWERS;
  const res = computeResults(a);
  const badges = new Set(unlockedBadges(a, res));
  const d = computeDiagnosis(a, res);
  const top = res.top;
  const groups = [['greencard', 'Green Card'], ['nonimmigrant', 'Não imigratórios']];
  const card = v => `<article class="visa-card" data-seal="${e(v.label)}" data-applicable="${v.applicable}">` +
    `<span class="visa-card__name">${e(v.visto)}</span><span class="visa-card__score">${v.applicable && v.score > 0 ? v.score : '—'}</span>` +
    `<span class="visa-card__bar"><span class="visa-card__fill" style="width:${v.score}%"></span></span>` +
    `<span class="visa-card__seal">${e(v.label)}</span></article>`;
  const quad = (cls, title, items) => `<div class="quad ${cls}"><h4>${title}</h4><ul>${items.map(t => `<li>${e(t)}</li>`).join('')}</ul></div>`;

  root.innerHTML = `
    <header class="vf-report__bar">
      <img src="/assets/visafit-logo-claro.webp?v=2" alt="VisaFit" width="116" height="28">
      <span>Relatório de probabilidade</span>
    </header>
    <div class="vf-report__body">
    <h3 class="report__title vf-report__title">Seu perfil para os EUA</h3>
    <dl class="fields">
      <div class="field"><dt>Nome</dt><dd>${e(a.nome)}</dd></div>
      <div class="field"><dt>Objetivo</dt><dd>${e(label('objetivo', a.objetivo))}</dd></div>
      <div class="field"><dt>Área</dt><dd>${e(label('profissao', a.profissao))}</dd></div>
      <div class="field"><dt>Formação</dt><dd>${e(label('formacao', a.formacao))}</dd></div>
    </dl>

    <div class="vf-annotated">
      ${note('O visto que mais combina com o perfil dela, entre os 7.')}
      <section class="path-card" data-state="revealed">
        <p class="path-card__kicker">Seu caminho</p>
        <p class="path-card__title">${e(top.visto)}</p>
        <p class="path-card__visa">${e(top.title)}</p>
        <span class="path-card__seal" data-seal="${e(top.label)}">${e(top.label)}</span>
      </section>
    </div>

    <div class="vf-annotated">
      ${note('A nota de cada visto, calculada pelas respostas. Quem tem empresa fora do Brasil também ganha nota no L-1.')}
      <section class="report__section">
        <header class="section-head"><h3>Compatibilidade</h3></header>
        <div class="radar-wrap">${radarSvg(res.visas)}</div>
        <div class="visa-cards">${groups.map(([g, t]) => `<div class="visa-group"><h4 class="visa-group__title">${t}</h4>${res.visas.filter(v => v.group === g).map(card).join('')}</div>`).join('')}</div>
      </section>
    </div>

    <div class="vf-annotated">
      ${note(`Conquistas que ela já tem e contam como evidência: ${badges.size} de ${BADGES.length}.`)}
      <section class="report__section">
        <header class="section-head"><h3>Conquistas</h3><span class="section-meta">${badges.size} / ${BADGES.length}</span></header>
        <ul class="badge-grid">${BADGES.map(b => `<li class="badge${badges.has(b.id) ? ' is-unlocked' : ''}" aria-label="${e(b.name)}, ${badges.has(b.id) ? 'conquistada' : 'bloqueada'}"><span class="badge__icon" aria-hidden="true">${b.icon}</span><span class="badge__name" aria-hidden="true">${e(b.name)}</span></li>`).join('')}</ul>
      </section>
    </div>

    <div class="vf-annotated">
      ${note('O que já pesa a favor, o que falta e os alertas do caso dela.')}
      <section class="report__section report__section--diag">
        <header class="section-head"><h3>Diagnóstico</h3></header>
        <div class="diagnosis">
          ${quad('quad--fortes', 'Pontos fortes', d.fortes)}
          ${quad('quad--lacunas', 'Lacunas', d.lacunas)}
          ${quad('quad--pode', 'Pode obter', d.podeObter)}
          ${quad('quad--alertas', 'Alertas', d.alertas)}
        </div>
      </section>
    </div>

    <div class="vf-annotated">
      ${note('Quanto a nota sobe com cada passo, e o segundo caminho possível.')}
      <div>
        <div class="next-level"><h4>Seu próximo nível</h4><ul>${d.proximoNivel.map(l => `<li><strong>${e(l.titulo)}:</strong> o ${e(l.visto)} sobe de ${l.de} para ${l.para}.<span>${e(l.acao)}</span></li>`).join('')}</ul></div>
        ${d.planoB ? `<p class="plan-b"><strong>Plano B:</strong> ${e(d.planoB.visto)} (${e(d.planoB.title)}), com ${d.planoB.score} pontos, ${e(d.planoB.label)}.</p>` : ''}
      </div>
    </div>
    </div>`;
}

// Cartão do topo da landing: o pedaço do relatório que mais chama atenção (caminho + gráfico).
const badgeIcons = ids => BADGES.filter(b => ids.includes(b.id)).slice(0, 5).map(b => `<span>${b.icon}</span>`).join('');

export function renderHeroCard(root, perfil = DEMO_PROFILES[0]) {
  const a = perfil.answers;
  const res = computeResults(a);
  const badges = unlockedBadges(a, res);
  const top = res.top;
  const icons = badgeIcons(badges);
  root.innerHTML = `
    <p class="hero-card__tag"><span aria-hidden="true"></span>Relatório de probabilidade</p>
    <p class="hero-card__title">${e(perfil.titulo)}</p>
    <div class="hero-card__path">
      <span>Seu caminho</span>
      <strong>${e(top.visto)}</strong>
      <em>${e(top.title)}</em>
      <b data-seal="${e(top.label)}">${e(top.label)}, nota ${top.score}</b>
    </div>
    <div class="hero-card__radar">${radarSvg(res.visas)}</div>
    <p class="hero-card__foot"><span class="hero-card__badges" aria-hidden="true">${icons}</span><span>${badges.length} conquistas</span></p>`;
}

// Barras verticais da landing (card grande do bento): a nota da Ana em cada visto.
export function renderScoreBars(root) {
  const res = computeResults(DEMO_ANSWERS);
  root.innerHTML = res.visas.map(v => {
    const n = v.applicable && v.score > 0 ? v.score : 0;
    const top = v.visto === res.top?.visto;
    return `<div class="bars__col${top ? ' is-top' : ''}"><span class="bars__val">${n ? n : '—'}</span>` +
      `<span class="bars__bar" style="--h:${Math.max(n, 4)}%"></span><span class="bars__name">${e(SHORT[v.visto] ?? v.visto)}</span></div>`;
  }).join('');
  root.setAttribute('aria-label', 'Notas da Ana: ' + res.visas.map(v => `${v.visto} ${v.applicable && v.score > 0 ? v.score : 'sem nota'}`).join(', '));
}

// Animação do cartão do topo: o gráfico "procura" o caminho (puxa para dois vistos que não
// são o resultado), assenta no resultado real do perfil e, no ciclo seguinte, troca de pessoa.
// Só pontos SVG, um requestAnimationFrame por transição; pausa fora da tela e respeita
// movimento reduzido (aí fica só o primeiro perfil).
export function animateHeroCard(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  startSheen(root);
  const area = root.querySelector('.radar .area');
  const dots = [...root.querySelectorAll('.radar .pt')];
  const title = root.querySelector('.hero-card__title');
  const pathBox = root.querySelector('.hero-card__path');
  const strong = pathBox?.querySelector('strong');
  const em = pathBox?.querySelector('em');
  const seal = pathBox?.querySelector('b');
  const foot = root.querySelector('.hero-card__foot');
  if (!area || dots.length !== 7 || !strong) return;
  const CX = 250, CY = 236, R = 150, N = 7;
  const pts = scores => scores.map((v, i) => {
    const a = ((-90 + (i * 360) / N) * Math.PI) / 180;
    return [CX + R * (v / 100) * Math.cos(a), CY + R * (v / 100) * Math.sin(a)];
  });
  const scoresDe = res => res.visas.map(v => (v.applicable ? Math.max(v.score, 0) : 0));
  const labels = [...root.querySelectorAll('.radar .lbl-score')];

  const ciclos = DEMO_PROFILES.map(perfil => {
    const res = computeResults(perfil.answers);
    const real = scoresDe(res);
    const outros = res.visas.map(v => v.visto).filter(v => v !== res.top.visto);
    const iscas = [outros[(perfil.titulo.length) % outros.length], outros[(perfil.titulo.length + 3) % outros.length]];
    const pull = name => real.map((v, i) => (res.visas[i].visto === name ? 74 : Math.round(v * 0.45)));
    return { perfil, res, real, badges: unlockedBadges(perfil.answers, res), estados: [
      ...iscas.map(n => ({ scores: pull(n), visto: n, title: 'analisando…' })),
      { scores: real, final: true },
    ] };
  });

  let cur = pts(ciclos[0].real), visible = true, p = 0, step = 0;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(root);
  const draw = q => {
    area.setAttribute('points', q.map(c => c.map(n => n.toFixed(1)).join(',')).join(' '));
    dots.forEach((d, i) => { d.setAttribute('cx', q[i][0].toFixed(1)); d.setAttribute('cy', q[i][1].toFixed(1)); });
  };
  const tween = (to, ms) => new Promise(done => {
    const from = cur, t0 = performance.now();
    const ease = t => 1 - Math.pow(1 - t, 3);
    const frame = now => {
      const t = Math.min(1, (now - t0) / ms), k = ease(t);
      cur = from.map((c, i) => [c[0] + (to[i][0] - c[0]) * k, c[1] + (to[i][1] - c[1]) * k]);
      draw(cur);
      t < 1 ? requestAnimationFrame(frame) : done();
    };
    requestAnimationFrame(frame);
  });
  // Troca de pessoa: título, notas do gráfico, selo e conquistas do novo perfil.
  const trocarPerfil = c => {
    title.textContent = c.perfil.titulo;
    const fresh = document.createElement('div');
    fresh.innerHTML = radarSvg(c.res.visas);
    const novos = [...fresh.querySelectorAll('.radar .lbl-score')];
    labels.forEach((l, i) => { if (!novos[i]) return; l.textContent = novos[i].textContent; l.setAttribute('style', novos[i].getAttribute('style') ?? ''); });
    const novosPts = [...fresh.querySelectorAll('.radar .pt')];
    dots.forEach((d, i) => { if (novosPts[i]) d.setAttribute('style', novosPts[i].getAttribute('style')); });
    foot.innerHTML = `<span class="hero-card__badges" aria-hidden="true">${badgeIcons(c.badges)}</span><span>${c.badges.length} conquistas</span>`;
  };
  const run = async () => {
    if (!visible || document.hidden) { setTimeout(run, 1000); return; }
    const c = ciclos[p];
    const s = c.estados[step];
    if (step === 0 && title.textContent !== c.perfil.titulo) trocarPerfil(c);
    strong.textContent = s.final ? c.res.top.visto : s.visto;
    em.textContent = s.final ? c.res.top.title : s.title;
    if (s.final) { seal.textContent = `${c.res.top.label}, nota ${c.res.top.score}`; seal.dataset.seal = c.res.top.label; seal.style.setProperty('--seal-color', SEAL_VAR[c.res.top.label] ?? ''); }
    seal.style.opacity = s.final ? '1' : '0';
    await tween(pts(s.scores), 900);
    step++;
    if (step >= c.estados.length) { step = 0; p = (p + 1) % ciclos.length; }
    setTimeout(run, s.final ? 4200 : 1100);
  };
  seal.style.transition = 'opacity 300ms cubic-bezier(.22,1,.36,1)';
  setTimeout(run, 1600);
}

// Selos que sobem e somem ao lado do cartão: pontos e conquistas da Ana, em ciclo.
export function heroChipTexts() {
  const badges = [], pts = [];
  for (const { answers } of DEMO_PROFILES) {
    const res = computeResults(answers);
    const got = unlockedBadges(answers, res);
    for (const b of BADGES) if (got.includes(b.id) && !badges.includes(`${b.icon} ${b.name}`)) badges.push(`${b.icon} ${b.name}`);
    const top = res.top;
    if (top) { const t = `<b>+${top.score}</b> pontos no ${SHORT[top.visto] ?? top.visto}`; if (!pts.includes(t)) pts.push(t); }
  }
  const out = [];
  for (let i = 0; i < Math.max(badges.length, pts.length); i++) { if (pts[i]) out.push(pts[i]); if (badges[i]) out.push(e(badges[i])); }
  return out;
}

// Reflexo: um friso desfocado atravessa o cartão na diagonal, do canto superior direito ao
// inferior esquerdo, de vez em quando (intervalo aleatório de 7 a 15 s). Bem apagado.
function startSheen(root) {
  const sheen = document.createElement('span');
  sheen.className = 'hero-card__sheen';
  sheen.setAttribute('aria-hidden', 'true');
  root.append(sheen);
  const passar = () => {
    if (!document.hidden) {
      sheen.classList.remove('is-on');
      void sheen.offsetWidth; // reinicia a animação
      sheen.classList.add('is-on');
    }
    setTimeout(passar, 7000 + Math.random() * 8000);
  };
  setTimeout(passar, 3500 + Math.random() * 3000);
}
