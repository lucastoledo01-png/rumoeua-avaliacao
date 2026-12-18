// Respostas do chat → objeto `p` que o calcScore do VisaMatch lê.
// Uma resposta pode preencher vários campos (ex.: t_premios alimenta EB-1A, O-1 e NIW).
// Só as perguntas visíveis entram: se uma edição esconde uma pergunta, a resposta dela sai.
import { QUESTIONS } from './script.js';

const PARTIAL = 'Não possuo, mas posso obter';

// Spec §4, bloco 2. `niw` pode ser um campo niw_* ('Sim') ou hab_* (true).
// Artes e exposições: o VisaMatch pergunta a todos; aqui só a artistas. Quem não é
// artista recebe 'Não' nos dois, como responderia no VisaMatch (−10 cada no O-1).
const TIER_FIELDS = {
  t_premios:    { eb1: 'eb1_premios',    o1: 'o1_premios',    niw: 'niw_premios' },
  t_assoc:      { eb1: 'eb1_assoc',      o1: 'o1_assoc',      niw: 'hab_associacao' },
  t_midia:      { eb1: 'eb1_midia',      o1: 'o1_midia',      niw: 'niw_reportagens' },
  t_avaliador:  { eb1: 'eb1_avaliador',  o1: 'o1_avaliador',  niw: 'niw_bancas' },
  t_contrib:    { eb1: 'eb1_contrib',    o1: 'o1_contrib' },
  t_lideranca:  { eb1: 'eb1_lideranca',  o1: 'o1_lideranca' },
  t_salario:    { eb1: 'eb1_salario',    o1: 'o1_salario',    niw: 'hab_salario' },
  t_artigos:    { eb1: 'eb1_artigos',    o1: 'o1_artigos',    niw: 'niw_artigos' },
  t_artes:      { eb1: 'eb1_artes',      o1: 'o1_artes' },
  t_exposicoes: { eb1: 'eb1_exposicoes', o1: 'o1_exposicoes' },
};

const TIER_VALUES = {
  A: { eb1: 'Sim',   o1: 'Sim', niw: true },
  B: { eb1: PARTIAL, o1: null,  niw: true },
  C: { eb1: PARTIAL, o1: null,  niw: false },
  D: { eb1: 'Não',   o1: 'Não', niw: false },
};

// Perguntas cujo value vai direto para um campo do VisaMatch.
const DIRECT = {
  formacao: 'grauFormacao',
  profissao: 'profissao',
  v_fundos: 'fundos',
  n_posicao: 'posicao',
  n_funcionarios: 'numFunc',
  n_faturamento: 'faturamento',
  n_investimento: 'investimento',
  area_formacao: 'areaAtuacaoFormacaoCod',
};

// Carreira: quais values contam como "Sim" e quais campos preenchem.
const CAREER = {
  c_cartas:    { accept: ['sim', 'consigo'], fields: { niw_cartas: 'Sim' } },
  c_pesquisa:  { accept: ['sim'], fields: { niw_pesquisa: 'Sim' } },
  c_palestras: { accept: ['sim'], fields: { niw_palestras: 'Sim' } },
  c_cursos:    { accept: ['sim'], fields: { niw_cursos: 'Sim' } },
  c_licenca:   { accept: ['sim'], fields: { niw_licencas: 'Sim', hab_licenca: true } },
};

const HABILIDADES = { diploma: 'hab_diploma', dez_anos: 'hab_10anos', reconhecimento: 'hab_reconhecimento' };

export function isVisible(q, answers) {
  return !q.showIf || q.showIf(answers);
}

export function visibleQuestions(answers) {
  return QUESTIONS.filter(q => isVisible(q, answers));
}

export function buildProfile(answers) {
  const p = {};
  for (const q of visibleQuestions(answers)) {
    const v = answers[q.id];
    if (v === undefined || v === null || v === '') continue;

    const tier = TIER_FIELDS[q.id];
    if (tier) {
      const t = TIER_VALUES[v];
      if (!t) continue;
      if (tier.eb1) p[tier.eb1] = t.eb1;
      if (tier.o1 && t.o1) p[tier.o1] = t.o1;
      if (tier.niw && t.niw) p[tier.niw] = tier.niw.startsWith('hab_') ? true : 'Sim';
      continue;
    }

    if (DIRECT[q.id]) { p[DIRECT[q.id]] = v; continue; }

    const career = CAREER[q.id];
    if (career) {
      if (career.accept.includes(v)) Object.assign(p, career.fields);
      continue;
    }

    if (q.id === 'c_habilidades') {
      const list = Array.isArray(v) ? v : [v];
      if (list.includes('nenhum')) continue;
      for (const item of list) if (HABILIDADES[item]) p[HABILIDADES[item]] = true;
      continue;
    }

    if (q.id === 'n_tratado') p.tratado = v === 'sim' ? 'Sim' : 'Não';
    if (q.id === 'n_um_ano') p.l1UmAno = v === 'sim' ? 'Sim' : 'Não';
  }
  // Não artista, depois de responder o bloco de reconhecimento: artes e exposições = 'Não'.
  if (answers.profissao && answers.profissao !== 'Artes' && answers.t_artigos) {
    p.eb1_artes = p.eb1_exposicoes = 'Não';
    p.o1_artes = p.o1_exposicoes = 'Não';
  }
  return p;
}

// O calcScore dá 80 para H-1B e Family sempre e 25 para L-1 sem empresa;
// por isso esses três só contam quando a pessoa tem a condição de entrada.
export function isApplicable(visto, answers) {
  if (visto === 'L-1') return answers.n_empresa === 'sim';
  if (visto === 'Family Based') return answers.v_familia === 'sim';
  if (visto === 'H-1B') return answers.v_oferta === 'sim';
  return true;
}
