// Notas por visto, "Seu caminho", badges e diagnóstico por regras. Sem DOM.
import { calcScore, getClass, parceiroDoVisto } from './scoring.js';
import { buildProfile, isApplicable, visibleQuestions } from './mapping.js';
import { ACTIONS } from './script.js';

// Ordem = desempate do "Seu caminho" e dos eixos do radar.
export const VISAS = [
  { visto: 'EB-2 NIW', group: 'greencard', title: 'Profissional de Interesse Nacional' },
  { visto: 'EB-1A', group: 'greencard', title: 'Talento Extraordinário' },
  { visto: 'O-1', group: 'nonimmigrant', title: 'Talento Extraordinário' },
  { visto: 'L-1', group: 'nonimmigrant', title: 'Executivo Internacional' },
  { visto: 'E-2', group: 'nonimmigrant', title: 'Investidor por Tratado' },
  { visto: 'H-1B', group: 'nonimmigrant', title: 'Profissional Contratado' },
  { visto: 'Family Based', group: 'greencard', title: 'Reunião Familiar' },
];

export const NOT_APPLICABLE = 'Não se aplica';
export const PENDING = 'Aguardando respostas';

// Perguntas que alimentam cada visto. Enquanto nenhuma foi respondida, o visto não tem
// nota nem veredito (o calcScore tem valores de base, ex.: O-1 começa com 10 e E-2 sem
// tratado vira -50, que apareceriam antes da pessoa responder qualquer coisa sobre eles).
const TALENT_IDS = ['t_premios', 't_assoc', 't_midia', 't_avaliador', 't_contrib', 't_lideranca', 't_salario', 't_artigos'];
const VISA_INPUTS = {
  'EB-2 NIW': ['profissao', 'formacao', 'area_formacao', ...TALENT_IDS, 'c_cartas', 'c_pesquisa', 'c_palestras', 'c_cursos', 'c_licenca', 'c_habilidades', 'v_fundos'],
  'EB-1A': [...TALENT_IDS, 't_artes', 't_exposicoes'],
  'O-1': TALENT_IDS,
  'L-1': ['n_empresa'],
  'E-2': ['n_tratado'],
  'H-1B': ['v_oferta'],
  'Family Based': ['v_familia'],
};
const INCOMPATIBLE = 'Perfil Incompatível';

const clamp = n => Math.max(0, Math.min(100, n));

// Respostas só das perguntas visíveis (uma edição pode esconder perguntas já respondidas).
function visibleAnswers(answers) {
  const out = {};
  for (const q of visibleQuestions(answers)) if (answers[q.id] !== undefined) out[q.id] = answers[q.id];
  return out;
}

export function computeResults(answers) {
  const p = buildProfile(answers);
  const answered = visibleAnswers(answers);
  const visas = VISAS.map(({ visto, group, title }) => {
    const raw = calcScore(visto, p);
    if (!VISA_INPUTS[visto].some(id => id in answered)) {
      return { visto, group, title, raw, score: 0, label: PENDING, partner: null, applicable: false, pending: true };
    }
    const applicable = isApplicable(visto, answers);
    if (!applicable) return { visto, group, title, raw, score: 0, label: NOT_APPLICABLE, partner: null, applicable };
    const { label, classificacao } = getClass(raw, visto);
    const partner = parceiroDoVisto(visto, classificacao, p);
    return { visto, group, title, raw, score: clamp(raw), label, classificacao, partner, applicable };
  });
  // "Seu caminho", regra do VisaMatch: vence a maior nota entre os compatíveis (nota ≥ 0).
  // Nota 0 conta, mas aparece sem número.
  // Empate: vence quem vem antes em VISAS.
  let top = null;
  for (const v of visas) {
    if (!v.applicable || v.raw < 0) continue;
    if (!top || v.raw > top.raw) top = v;
  }
  return { visas, top };
}

// "+N pontos" = o que a ÚLTIMA resposta somou à nota de um visto que está em análise agora.
// Usa a nota bruta (raw) antes e depois, calculada para todos os vistos, e não a nota exibida:
// um visto que acaba de entrar na análise (ex.: EB-2 NIW depois de "Não" na cidadania) chegava
// com a nota das respostas antigas e aparecia como "+20". Auditoria: tools/auditoria/pontos.mjs.
const limitar = n => Math.max(0, Math.min(100, n));
export function scoreDeltas(prev = [], next = []) {
  return next
    .map(n => {
      const antes = prev.find(p => p.visto === n.visto);
      if (n.applicable === false) return null;
      if (n.raw !== undefined && antes?.raw !== undefined) return { visto: n.visto, delta: limitar(n.raw) - limitar(antes.raw) };
      if (!antes || antes.applicable === false) return null;
      return { visto: n.visto, delta: n.score - antes.score };
    })
    .filter(d => d && d.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 2);
}

// ── Badges ────────────────────────────────────────────────────────
export const BADGES = [
  { id: 'doutor', icon: '🎓', name: 'Doutor(a)', blurb: 'Tem doutorado.', group: 'formacao' },
  { id: 'mestre', icon: '📜', name: 'Mestre', blurb: 'Tem mestrado.', group: 'formacao' },
  { id: 'veterano', icon: '⏳', name: 'Veterano(a)', blurb: '10 anos ou mais de experiência.', group: 'formacao' },
  { id: 'premiado', icon: '🏆', name: 'Premiado(a)', blurb: 'Prêmios de alcance nacional ou internacional.', group: 'reconhecimento' },
  { id: 'membro-de-elite', icon: '💎', name: 'Membro de elite', blurb: 'Associação seletiva de peso.', group: 'reconhecimento' },
  { id: 'na-midia', icon: '📰', name: 'Na mídia', blurb: 'Reportagens ou entrevistas sobre você.', group: 'reconhecimento' },
  { id: 'jurado', icon: '⚖️', name: 'Jurado(a)', blurb: 'Avaliou o trabalho de outros em bancas importantes.', group: 'reconhecimento' },
  { id: 'inovador', icon: '💡', name: 'Inovador(a)', blurb: 'Contribuição original usada por outros.', group: 'reconhecimento' },
  { id: 'lider', icon: '🧭', name: 'Líder', blurb: 'Papel crítico em organização reconhecida.', group: 'reconhecimento' },
  { id: 'top-salario', icon: '💰', name: 'Top salário', blurb: 'Remuneração bem acima da média.', group: 'reconhecimento' },
  { id: 'autor-publicado', icon: '✍️', name: 'Autor(a) publicado(a)', blurb: 'Artigos em revistas reconhecidas.', group: 'reconhecimento' },
  { id: 'bem-recomendado', icon: '✉️', name: 'Bem recomendado(a)', blurb: 'Já tem cartas de recomendação.', group: 'carreira' },
  { id: 'pesquisador', icon: '🔬', name: 'Pesquisador(a)', blurb: 'Participou de projetos de pesquisa.', group: 'carreira' },
  { id: 'palestrante', icon: '🎤', name: 'Palestrante', blurb: 'Palestras ou eventos na área.', group: 'carreira' },
  { id: 'licenciado', icon: '🪪', name: 'Licenciado(a)', blurb: 'Registro em conselho ou certificação.', group: 'carreira' },
  { id: 'empresario', icon: '🏢', name: 'Empresário(a)', blurb: 'Fundador(a) ou sócio(a) de empresa.', group: 'negocios' },
  { id: 'investidor', icon: '📈', name: 'Investidor(a)', blurb: 'Pretende investir US$ 51 mil ou mais.', group: 'negocios' },
  { id: 'cidadao-do-tratado', icon: '🌐', name: 'Cidadania de tratado', blurb: 'Cidadania de país com tratado E-2.', group: 'negocios' },
  { id: 'familia-nos-eua', icon: '🏡', name: 'Família nos EUA', blurb: 'Parente próximo cidadão ou residente.', group: 'vinculos' },
  { id: 'oferta-na-mao', icon: '🤝', name: 'Oferta na mão', blurb: 'Oferta de emprego nos EUA.', group: 'vinculos' },
  { id: 'perfil-forte', icon: '💪', name: 'Perfil Forte', blurb: 'Algum visto com 70 pontos ou mais.', group: 'especiais' },
  { id: 'multiplos-caminhos', icon: '🔀', name: 'Múltiplos caminhos', blurb: 'Três ou mais vistos com 40 pontos ou mais.', group: 'especiais' },
  { id: 'talento-extraordinario', icon: '⭐', name: 'Talento extraordinário', blurb: 'EB-1A com 50 pontos ou mais.', group: 'especiais' },
];

const TEN_YEARS = new Set([
  'Tecnólogo com mais de 10 anos de experiência',
  'Superior incompleto com mais de 10 anos',
  'Sem formação acadêmica, mas com 10 anos de experiência',
]);
const BIG_INVESTMENT = new Set(['Acima de US$ 100 mil', 'Entre US$ 51k e US$ 100k']);
const OWNER = new Set(['Fundador / Empreendedor', 'Sócio / Acionista']);

const has = (a, id, value) => a[id] === value;
const skills = a => (Array.isArray(a.c_habilidades) && !a.c_habilidades.includes('nenhum') ? a.c_habilidades : []);
const applicable = r => r.visas.filter(v => v.applicable);

const BADGE_RULES = {
  'doutor': a => has(a, 'formacao', 'Doutorado'),
  'mestre': a => has(a, 'formacao', 'Mestrado'),
  'veterano': a => skills(a).includes('dez_anos') || TEN_YEARS.has(a.formacao),
  'premiado': a => has(a, 't_premios', 'A'),
  'membro-de-elite': a => has(a, 't_assoc', 'A'),
  'na-midia': a => has(a, 't_midia', 'A') || has(a, 't_midia', 'B'),
  'jurado': a => has(a, 't_avaliador', 'A'),
  'inovador': a => has(a, 't_contrib', 'A'),
  'lider': a => has(a, 't_lideranca', 'A'),
  'top-salario': a => has(a, 't_salario', 'A'),
  'autor-publicado': a => has(a, 't_artigos', 'A'),
  'bem-recomendado': a => has(a, 'c_cartas', 'sim'),
  'pesquisador': a => has(a, 'c_pesquisa', 'sim'),
  'palestrante': a => has(a, 'c_palestras', 'sim'),
  'licenciado': a => has(a, 'c_licenca', 'sim'),
  'empresario': a => OWNER.has(a.n_posicao),
  'investidor': a => BIG_INVESTMENT.has(a.n_investimento),
  'cidadao-do-tratado': a => has(a, 'n_tratado', 'sim'),
  'familia-nos-eua': a => has(a, 'v_familia', 'sim'),
  'oferta-na-mao': a => has(a, 'v_oferta', 'sim'),
  'perfil-forte': (a, r) => applicable(r).some(v => v.score >= 70),
  'multiplos-caminhos': (a, r) => applicable(r).filter(v => v.score >= 40).length >= 3,
  'talento-extraordinario': (a, r) => (r.visas.find(v => v.visto === 'EB-1A')?.raw ?? 0) >= 50,
};

export function unlockedBadges(answers, results) {
  const a = visibleAnswers(answers);
  return BADGES.filter(b => BADGE_RULES[b.id](a, results)).map(b => b.id);
}

// ── Diagnóstico ───────────────────────────────────────────────────
const TALENT_NIW = ['t_premios', 't_assoc', 't_midia', 't_avaliador', 't_salario', 't_artigos'];
const TALENT_ALL = [...TALENT_NIW, 't_contrib', 't_lideranca'];
const CAREER = ['c_cartas', 'c_pesquisa', 'c_palestras', 'c_cursos', 'c_licenca', 'c_habilidades'];

// Perguntas que pesam em cada visto: ordenam "fortes" e filtram "lacunas".
const RELEVANCE = {
  'EB-2 NIW': ['formacao', ...CAREER, ...TALENT_NIW],
  'EB-1A': [...TALENT_ALL, 't_artes', 't_exposicoes'],
  'O-1': TALENT_ALL,
  'L-1': ['n_empresa', 'n_posicao', 'n_funcionarios', 'n_faturamento'],
  'E-2': ['n_tratado', 'n_investimento'],
  'H-1B': ['v_oferta'],
  'Family Based': ['v_familia'],
};

const MAX_ITEMS = 5;
const STRONG_DEGREES = new Set(['Doutorado', 'Mestrado']);
// B (menor escala) é ponto forte só quando a pergunta pesa no visto do topo (ex.: dá crédito cheio no NIW).
const TIER_KIND = { A: 'forte', B: 'forte', C: 'podeObter', D: 'lacuna' };

function classify(q, v) {
  const label = q.options?.find(o => o.value === v)?.label ?? String(v);
  if (q.tiers) return TIER_KIND[v] ? [{ kind: TIER_KIND[v], label, onlyIfRelevant: v === 'B' }] : [];
  if (q.id === 'formacao') return STRONG_DEGREES.has(v) ? [{ kind: 'forte', label }] : [];
  // Como no VisaMatch (f79a562): cidadania de tratado é "fortalecer", porque o chat não
  // pergunta qual país e precisa ser comprovada.
  if (q.id === 'n_tratado' && v === 'sim') return [{ kind: 'podeObter', label }];
  if (q.type === 'multi') {
    const list = Array.isArray(v) ? v : [v];
    if (list.includes('nenhum')) return [{ kind: 'lacuna', label }];
    return list.map(item => ({ kind: 'forte', label: q.options.find(o => o.value === item)?.label ?? item }));
  }
  if (v === 'sim') return [{ kind: 'forte', label }];
  if (v === 'consigo') return [{ kind: 'podeObter', label }];
  if (v === 'nao') return [{ kind: 'lacuna', label }];
  return [];
}

const ALERTS = [
  {
    visto: 'EB-2 NIW',
    when: a => a.formacao === 'Bacharelado/Licenciatura concluído há menos de 5 anos',
    text: () => 'Graduação concluída há menos de 5 anos pesa contra no EB-2 NIW. Uma pós-graduação ou mais anos de experiência mudam esse quadro.',
  },
  {
    visto: null,
    when: a => a.v_fundos === 'Não tenho disponibilidade',
    text: () => 'Hoje você não tem recursos disponíveis para o processo. Vale planejar os custos antes de dar entrada.',
  },
  {
    visto: 'E-2',
    when: a => a.n_tratado === 'nao',
    text: () => 'O E-2 exige cidadania de um país com tratado. O Brasil não tem tratado E-2.',
  },
  {
    visto: 'EB-1A',
    when: (a, r, nA) => nA < 3,
    text: nA => `O EB-1A pede evidência forte em pelo menos 3 critérios. Hoje você tem ${nA} no nível mais alto.`,
  },
  {
    visto: 'H-1B',
    when: (a, r) => r.visas.find(v => v.visto === 'H-1B')?.applicable,
    text: () => 'O H-1B depende de sorteio anual: ter a oferta não garante o visto.',
  },
  {
    visto: 'Family Based',
    when: (a, r) => r.visas.find(v => v.visto === 'Family Based')?.applicable,
    text: () => 'O tempo de espera do green card por família varia muito conforme o parentesco e a categoria.',
  },
];

// Relevantes ao visto do topo primeiro, mantendo a ordem do roteiro.
const byRelevance = (items, relevant) =>
  [...items].sort((x, y) => Number(relevant.includes(y.id)) - Number(relevant.includes(x.id)));

export function computeDiagnosis(answers, results) {
  const a = visibleAnswers(answers);
  const topVisto = results.top?.visto ?? null;
  const relevant = RELEVANCE[topVisto] ?? [];

  const buckets = { forte: [], lacuna: [], podeObter: [] };
  for (const q of visibleQuestions(answers)) {
    if (a[q.id] === undefined) continue;
    for (const item of classify(q, a[q.id])) {
      if (item.onlyIfRelevant && !relevant.includes(q.id)) continue;
      buckets[item.kind].push({ id: q.id, title: q.title, label: item.label });
    }
  }

  const fortes = byRelevance(buckets.forte, relevant).map(i => `${i.title}: ${i.label}`);
  const podeObter = byRelevance(buckets.podeObter, relevant).map(i => `${i.title}: ${i.label}`);
  const lacunas = (topVisto ? buckets.lacuna.filter(i => relevant.includes(i.id)) : buckets.lacuna)
    .map(i => `${i.title}: ainda sem evidência`);

  const nA = TALENT_ALL.filter(id => a[id] === 'A').length;
  const alertas = ALERTS
    .filter(al => al.when(a, results, nA))
    .sort((x, y) => Number(y.visto === topVisto) - Number(x.visto === topVisto))
    .map(al => al.text(nA));

  return {
    fortes: fortes.slice(0, MAX_ITEMS),
    lacunas: lacunas.slice(0, MAX_ITEMS),
    podeObter: podeObter.slice(0, MAX_ITEMS),
    alertas: alertas.slice(0, MAX_ITEMS),
    proximoNivel: computeNextLevel(answers, results),
    planoB: computePlanB(results),
  };
}

// ── Próximo nível e plano B ───────────────────────────────────────
// Só critérios que a pessoa pode construir (talento e carreira). Família, oferta,
// empresa e tratado ficam de fora: não dependem de esforço, e alguns mudam quais
// perguntas aparecem.
const BEST = { tiers: 'A', simConsigo: 'sim' };
const MAX_LEVELS = 3;

function bestValue(q) {
  if (q.tiers) return BEST.tiers;
  if (q.options?.some(o => o.value === 'consigo')) return BEST.simConsigo;
  return null;
}

// Para o visto do topo: quanto a nota sobe se cada critério fraco ficar no nível
// máximo. Recalcula com o mesmo calcScore, sem inventar número.
export function computeNextLevel(answers, results) {
  const top = results.top;
  if (!top || top.score >= 100) return [];
  const a = visibleAnswers(answers);
  const out = [];
  for (const q of visibleQuestions(answers)) {
    if (!ACTIONS[q.id] || a[q.id] === undefined) continue;
    const best = bestValue(q);
    if (!best || a[q.id] === best) continue;
    const next = computeResults({ ...answers, [q.id]: best }).visas.find(v => v.visto === top.visto);
    if (!next?.applicable || next.score <= top.score) continue;
    out.push({ id: q.id, titulo: q.title, visto: top.visto, de: top.score, para: next.score, acao: ACTIONS[q.id] });
  }
  return out.sort((x, y) => (y.para - y.de) - (x.para - x.de)).slice(0, MAX_LEVELS);
}

// Segundo visto mais compatível (mesma regra do "Seu caminho", sem o topo).
export function computePlanB(results) {
  let best = null;
  for (const v of results.visas) {
    if (!v.applicable || v.raw < 0 || v.visto === results.top?.visto) continue;
    if (!best || v.raw > best.raw) best = v;
  }
  return best ? { visto: best.visto, title: best.title, score: best.score, label: best.label } : null;
}
