// Relatório de exemplo da landing: respostas fictícias passadas pelo MESMO cálculo da
// avaliação (computeResults, badges, diagnóstico), desenhadas com as classes do relatório
// real. Assim a vitrine nunca promete algo que a ferramenta não entrega.
import { VISAS, BADGES, computeResults, unlockedBadges, computeDiagnosis } from './results.js';
import { QUESTIONS } from './script.js';
import { escapeHtml as e } from './text.js';

export const DEMO_ANSWERS = {
  nome: 'Ana Ribeiro', objetivo: 'trabalhar', profissao: 'Engenheiro',
  formacao: 'Bacharelado/Licenciatura concluído há mais de 5 anos',
  t_premios: 'B', t_assoc: 'C', t_midia: 'B', t_avaliador: 'B', t_contrib: 'A', t_lideranca: 'B', t_salario: 'C', t_artigos: 'D',
  c_cartas: 'consigo', c_pesquisa: 'consigo', c_palestras: 'sim', c_cursos: 'sim', c_licenca: 'sim', c_habilidades: ['diploma', 'dez_anos'],
  n_empresa: 'sim', n_posicao: 'Executivo / Gerente', n_funcionarios: 'Entre 11 e 50 funcionários', n_faturamento: 'Entre R$ 2 e 5 milhões/ano',
  n_tratado: 'nao', v_familia: 'nao', v_oferta: 'nao', v_fundos: 'Sim, mas prefiro parcelar',
};

const SEAL_HEX = {
  'Perfil Forte': '#1E7B53', 'Perfil Moderado': '#2F5F9E', 'Perfil em Desenvolvimento': '#A86A12',
  'Perfil Incompatível': '#A53338', 'Não se aplica': '#8A94A2',
};
const SHORT = { 'EB-2 NIW': 'NIW', 'Family Based': 'Family' };
const label = (id, v) => QUESTIONS.find(q => q.id === id)?.options?.find(o => o.value === v)?.label ?? v;

function radarSvg(visas) {
  const CX = 250, CY = 236, R = 150, N = visas.length;
  const ang = i => ((-90 + (i * 360) / N) * Math.PI) / 180;
  const pt = (i, r) => [CX + r * Math.cos(ang(i)), CY + r * Math.sin(ang(i))];
  const poly = f => visas.map((v, i) => pt(i, R * f(v)).map(n => n.toFixed(1)).join(',')).join(' ');
  const rings = [0.25, 0.5, 0.75, 1].map(k => `<polygon class="grid" points="${poly(() => k)}"/>`).join('');
  const axes = visas.map((_, i) => { const [x, y] = pt(i, R); return `<line class="axis" x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('');
  const dots = visas.map((v, i) => { const [x, y] = pt(i, R * v.score / 100); return `<circle class="pt" r="6" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" fill="${SEAL_HEX[v.label] ?? SEAL_HEX['Não se aplica']}"/>`; }).join('');
  const labels = visas.map((v, i) => {
    const [x, y] = pt(i, R + 26);
    const anchor = Math.abs(x - CX) < 8 ? 'middle' : x > CX ? 'start' : 'end';
    const base = y < CY - R * 0.6 ? y - 14 : y > CY + R * 0.6 ? y + 10 : y - 4;
    const color = v.applicable ? SEAL_HEX[v.label] : '';
    return `<text class="lbl" x="${x.toFixed(1)}" y="${base.toFixed(1)}" text-anchor="${anchor}">${e(SHORT[v.visto] ?? v.visto)}</text>` +
      `<text class="lbl-score" x="${x.toFixed(1)}" y="${(base + 17).toFixed(1)}" text-anchor="${anchor}"${color ? ` style="fill:${color}"` : ''}>${v.applicable ? v.score : '—'}</text>`;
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
    `<span class="visa-card__name">${e(v.visto)}</span><span class="visa-card__score">${v.applicable ? v.score : '—'}</span>` +
    `<span class="visa-card__bar"><span class="visa-card__fill" style="width:${v.score}%"></span></span>` +
    `<span class="visa-card__seal">${e(v.label)}</span></article>`;
  const quad = (cls, title, items) => `<div class="quad ${cls}"><h4>${title}</h4><ul>${items.map(t => `<li>${e(t)}</li>`).join('')}</ul></div>`;

  root.innerHTML = `
    <header class="vf-report__head">
      <img class="report__logo" src="/assets/visafit-logo.webp" alt="VisaFit" width="132" height="32">
      <p class="report__tagline"><span class="report__dot" aria-hidden="true"></span>Relatório de probabilidade</p>
      <h2 class="report__title">Seu perfil para os EUA</h2>
    </header>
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
    </div>`;
}
