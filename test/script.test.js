import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS, QUESTIONS, MESSAGES } from '../public/js/script.js';

const byId = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));
const values = id => byId[id].options.map(o => o.value);

const GRAU = [
  'Doutorado',
  'Mestrado',
  'Bacharelado/Licenciatura concluído há mais de 5 anos',
  'Bacharelado/Licenciatura concluído há menos de 5 anos',
  'Tecnólogo com mais de 10 anos de experiência',
  'Tecnólogo com menos de 10 anos de experiência',
  'Superior incompleto com mais de 10 anos',
  'Superior incompleto com menos de 10 anos',
  'Sem formação acadêmica, mas com 10 anos de experiência',
  'Sem formação acadêmica e sem 10 anos de experiência',
];
const FUNDOS = ['Sim, tenho os fundos', 'Sim, mas prefiro parcelar', 'Talvez, preciso entender melhor', 'Não tenho disponibilidade'];
const POSICAO = ['Fundador / Empreendedor', 'Sócio / Acionista', 'Executivo / Gerente', 'Funcionário com Conhecimento Especializado'];
const NUMFUNC = ['Mais de 50 funcionários', 'Entre 11 e 50 funcionários', 'Entre 5 e 10 funcionários', 'Menos de 5 funcionários'];
const FATURAMENTO = ['Acima de R$ 5 milhões/ano', 'Entre R$ 2 e 5 milhões/ano', 'Entre R$ 1 e 2 milhões/ano', 'Menos de R$ 1 milhão/ano'];
const INVESTIMENTO = ['Acima de US$ 100 mil', 'Entre US$ 51k e US$ 100k', 'Entre US$ 26k e US$ 50k', 'Menos de US$ 25k', 'Sem previsão de investimento'];
const PROFISSAO = ['Engenheiro', 'Médico', 'Dentista', 'Veterinário', 'Advogado', 'Desenvolvedor / TI', 'Piloto', 'Analista', 'Arquiteto', 'Enfermeiro', 'Marketing', 'Gestão', 'Educação', 'Artes', 'Outra'];

// Mesma lista de bônus do calcScore (scoring.js).
const PROF_BONUS = ['Engenheiro', 'Médico', 'Dentista', 'Veterinário', 'Advogado', 'Desenvolvedor', 'TI', 'Piloto', 'Analista'];

const visibleCount = answers => QUESTIONS.filter(q => !q.showIf || q.showIf(answers)).length;

test('ids únicos', () => {
  const ids = QUESTIONS.map(q => q.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('toda single/multi tem ≥2 opções e values únicos', () => {
  for (const q of QUESTIONS.filter(q => q.type === 'single' || q.type === 'multi')) {
    assert.ok(q.options.length >= 2, q.id);
    const v = q.options.map(o => o.value);
    assert.equal(new Set(v).size, v.length, q.id);
  }
});

test('toda pergunta tem bloco válido, prompt e title', () => {
  const blockIds = BLOCKS.map(b => b.id);
  for (const q of QUESTIONS) {
    assert.ok(blockIds.includes(q.block), q.id);
    assert.ok(q.prompt && q.title, q.id);
    assert.ok(['text', 'single', 'multi'].includes(q.type), q.id);
  }
});

test('perguntas tiers têm exatamente os values A,B,C,D', () => {
  const tiers = QUESTIONS.filter(q => q.tiers);
  assert.equal(tiers.length, 10);
  for (const q of tiers) assert.deepEqual(values(q.id), ['A', 'B', 'C', 'D'], q.id);
});

test('formacao, v_fundos, n_posicao, n_funcionarios, n_faturamento, n_investimento, profissao usam exatamente as strings das Restrições globais', () => {
  assert.deepEqual(values('formacao'), GRAU);
  assert.deepEqual(values('v_fundos'), FUNDOS);
  assert.deepEqual(values('n_posicao'), POSICAO);
  assert.deepEqual(values('n_funcionarios'), NUMFUNC);
  assert.deepEqual(values('n_faturamento'), FATURAMENTO);
  assert.deepEqual(values('n_investimento'), INVESTIMENTO);
  assert.deepEqual(values('profissao'), PROFISSAO);
});

test('só Engenheiro, Médico, Dentista, Veterinário, Advogado, Desenvolvedor / TI, Piloto, Analista contêm palavra de bônus', () => {
  const withBonus = values('profissao').filter(v => PROF_BONUS.some(x => v.includes(x)));
  assert.deepEqual(withBonus, ['Engenheiro', 'Médico', 'Dentista', 'Veterinário', 'Advogado', 'Desenvolvedor / TI', 'Piloto', 'Analista']);
});

test('sim/não usam os values sim, consigo, nao e c_habilidades tem nenhum exclusivo', () => {
  for (const id of ['c_cartas', 'c_pesquisa', 'c_palestras', 'c_cursos', 'c_licenca']) {
    assert.deepEqual(values(id), ['sim', 'consigo', 'nao'], id);
  }
  for (const id of ['n_empresa', 'n_tratado', 'v_familia', 'v_oferta']) {
    assert.deepEqual(values(id), ['sim', 'nao'], id);
  }
  assert.equal(byId.c_habilidades.type, 'multi');
  assert.deepEqual(values('c_habilidades'), ['diploma', 'dez_anos', 'reconhecimento', 'nenhum']);
  assert.equal(byId.c_habilidades.options.find(o => o.value === 'nenhum').exclusive, true);
});

test('todo bloco tem mensagem blockDone', () => {
  assert.deepEqual(BLOCKS.map(b => b.id), ['perfil', 'reconhecimento', 'carreira', 'negocios', 'vinculos']);
  for (const b of BLOCKS) assert.ok(MESSAGES.blockDone[b.id], b.id);
});

test('mensagens obrigatórias existem e a de nome dispara o onboarding', () => {
  assert.ok(MESSAGES.intro.length > 0);
  assert.ok(MESSAGES.after.nome.join('').includes('data-onboarding'));
  for (const k of ['firstBadge', 'fiveBadges', 'halfway', 'strongVisa']) assert.ok(MESSAGES.dynamic[k], k);
  assert.ok(MESSAGES.beforeLead.length > 0 && MESSAGES.afterLead.length > 0);
});

test('total sem ramificações = 23; com empresa + tratado + artes = 29', () => {
  assert.equal(visibleCount({}), 23);
  assert.equal(visibleCount({ n_empresa: 'sim', n_tratado: 'sim', profissao: 'Artes' }), 29);
});

test('quem já abriu o relatório: mensagem do nome sem citar o relatório nem disparar o dedinho', () => {
  const msg = MESSAGES.afterIfReportSeen.nome.join(' ');
  assert.ok(msg.includes('{tratamento}'));
  assert.ok(!msg.includes('relatório'));
  assert.ok(!msg.includes('data-onboarding'));
});

test('mensagens da análise, do fim e da falha do envio existem', () => {
  assert.ok(MESSAGES.readyForResult.includes('{nome}'));
  assert.ok(MESSAGES.resultCta.length > 0);
  assert.ok(Array.isArray(MESSAGES.analysis) && MESSAGES.analysis.length >= 3);
  // Relatório bloqueado: nenhuma fala do guia pode entregar visto ou nota antes do fim.
  for (const key of ['leader', 'strongVisa']) assert.ok(!/\{visto\}|\{n\}/.test(MESSAGES.dynamic[key]), key);
  assert.ok(MESSAGES.finalOptions.diagnosis && MESSAGES.finalOptions.specialist);
  assert.ok(MESSAGES.afterDiagnosis.length > 0);
  assert.ok(MESSAGES.afterSpecialist.includes('{link}'));
  assert.ok(MESSAGES.leadQueued.length > 0);
  assert.ok(!MESSAGES.afterLead.join(' ').includes('seção 03')); // no celular a seção fica em outra tela
});
