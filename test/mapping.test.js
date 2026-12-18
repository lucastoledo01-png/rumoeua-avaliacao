import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isVisible, visibleQuestions, buildProfile, isApplicable } from '../public/js/mapping.js';
import { QUESTIONS } from '../public/js/script.js';

const PARTIAL = 'Não possuo, mas posso obter';

test('tier A em t_premios', () => {
  const p = buildProfile({ t_premios: 'A' });
  assert.equal(p.eb1_premios, 'Sim');
  assert.equal(p.o1_premios, 'Sim');
  assert.equal(p.niw_premios, 'Sim');
});

test('tier B em t_assoc', () => {
  const p = buildProfile({ t_assoc: 'B' });
  assert.equal(p.eb1_assoc, PARTIAL);
  assert.equal(p.o1_assoc, undefined);
  assert.equal(p.hab_associacao, true);
});

test('tier C em t_midia', () => {
  const p = buildProfile({ t_midia: 'C' });
  assert.equal(p.eb1_midia, PARTIAL);
  assert.equal(p.o1_midia, undefined);
  assert.equal(p.niw_reportagens, undefined);
});

test('tier D em t_salario', () => {
  const p = buildProfile({ t_salario: 'D' });
  assert.equal(p.eb1_salario, 'Não');
  assert.equal(p.o1_salario, 'Não');
  assert.equal(p.hab_salario, undefined);
});

test('t_contrib e t_lideranca não têm campo NIW', () => {
  const p = buildProfile({ t_contrib: 'A', t_lideranca: 'A' });
  assert.deepEqual(Object.keys(p).sort(), ['eb1_contrib', 'eb1_lideranca', 'o1_contrib', 'o1_lideranca']);
});

test('artes e exposições: artista usa os tiers; não artista recebe Não depois do bloco', () => {
  const art = buildProfile({ profissao: 'Artes', t_artes: 'A', t_exposicoes: 'D' });
  assert.equal(art.eb1_artes, 'Sim');
  assert.equal(art.o1_artes, 'Sim');
  assert.equal(art.eb1_exposicoes, 'Não');
  assert.equal(art.o1_exposicoes, 'Não');
  assert.equal(buildProfile({ profissao: 'Engenheiro' }).o1_artes, undefined);
  const eng = buildProfile({ profissao: 'Engenheiro', t_artigos: 'A' });
  assert.equal(eng.o1_artes, 'Não');
  assert.equal(eng.o1_exposicoes, 'Não');
});

test('área de formação e 1 ano no L-1 viram campos do VisaMatch', () => {
  assert.equal(buildProfile({ formacao: 'Mestrado', area_formacao: 'different' }).areaAtuacaoFormacaoCod, 'different');
  assert.equal(buildProfile({ formacao: 'Ensino Médio / Sem Formação Superior', area_formacao: 'direct' }).areaAtuacaoFormacaoCod, undefined);
  assert.equal(buildProfile({ n_empresa: 'sim', n_um_ano: 'nao' }).l1UmAno, 'Não');
  assert.equal(buildProfile({ n_empresa: 'sim', n_um_ano: 'sim' }).l1UmAno, 'Sim');
  assert.equal(buildProfile({ n_empresa: 'nao', n_um_ano: 'nao' }).l1UmAno, undefined);
});

test("c_cartas 'consigo'", () => {
  assert.equal(buildProfile({ c_cartas: 'consigo' }).niw_cartas, 'Sim');
  assert.equal(buildProfile({ c_cartas: 'sim' }).niw_cartas, 'Sim');
  assert.equal(buildProfile({ c_cartas: 'nao' }).niw_cartas, undefined);
});

test("c_pesquisa, c_palestras, c_cursos: só 'sim' preenche", () => {
  const p = buildProfile({ c_pesquisa: 'sim', c_palestras: 'consigo', c_cursos: 'sim' });
  assert.equal(p.niw_pesquisa, 'Sim');
  assert.equal(p.niw_palestras, undefined);
  assert.equal(p.niw_cursos, 'Sim');
});

test("c_licenca 'sim'", () => {
  const p = buildProfile({ c_licenca: 'sim' });
  assert.equal(p.niw_licencas, 'Sim');
  assert.equal(p.hab_licenca, true);
  const q = buildProfile({ c_licenca: 'consigo' });
  assert.equal(q.niw_licencas, undefined);
  assert.equal(q.hab_licenca, undefined);
});

test('c_habilidades preenche os hab_*', () => {
  const p = buildProfile({ c_habilidades: ['diploma', 'dez_anos', 'reconhecimento'] });
  assert.equal(p.hab_diploma, true);
  assert.equal(p.hab_10anos, true);
  assert.equal(p.hab_reconhecimento, true);
});

test('nenhum anula os outros', () => {
  const p = buildProfile({ c_habilidades: ['diploma', 'nenhum'] });
  assert.equal(p.hab_diploma, undefined);
  assert.equal(p.hab_10anos, undefined);
  assert.equal(p.hab_reconhecimento, undefined);
});

test('ignora respostas de perguntas ocultas', () => {
  const answers = {
    n_empresa: 'nao', n_posicao: 'Sócio / Acionista', n_funcionarios: 'Mais de 50 funcionários', n_faturamento: 'Acima de R$ 5 milhões/ano',
    n_tratado: 'nao', n_investimento: 'Acima de US$ 100 mil',
    profissao: 'Engenheiro', t_artes: 'A',
  };
  const p = buildProfile(answers);
  assert.equal(p.posicao, undefined);
  assert.equal(p.numFunc, undefined);
  assert.equal(p.faturamento, undefined);
  assert.equal(p.investimento, undefined);
  assert.equal(p.eb1_artes, undefined);
  assert.equal(isApplicable('L-1', answers), false);
});

test('isApplicable', () => {
  assert.equal(isApplicable('L-1', { n_empresa: 'sim' }), true);
  assert.equal(isApplicable('L-1', { n_empresa: 'nao' }), false);
  assert.equal(isApplicable('L-1', {}), false);
  assert.equal(isApplicable('Family Based', { v_familia: 'sim' }), true);
  assert.equal(isApplicable('Family Based', { v_familia: 'nao' }), false);
  assert.equal(isApplicable('H-1B', { v_oferta: 'sim' }), true);
  assert.equal(isApplicable('H-1B', {}), false);
  for (const v of ['EB-2 NIW', 'EB-1A', 'O-1', 'E-2']) assert.equal(isApplicable(v, {}), true, v);
});

test("formacao, profissao, v_fundos, n_tratado ('sim'→'Sim', 'nao'→'Não') e os campos de negócio passam o value direto", () => {
  const p = buildProfile({
    formacao: 'Mestrado', profissao: 'Desenvolvedor / TI', v_fundos: 'Sim, mas prefiro parcelar',
    n_empresa: 'sim', n_posicao: 'Executivo / Gerente', n_funcionarios: 'Entre 5 e 10 funcionários', n_faturamento: 'Entre R$ 1 e 2 milhões/ano',
    n_tratado: 'sim', n_investimento: 'Menos de US$ 25k',
  });
  assert.equal(p.grauFormacao, 'Mestrado');
  assert.equal(p.profissao, 'Desenvolvedor / TI');
  assert.equal(p.fundos, 'Sim, mas prefiro parcelar');
  assert.equal(p.posicao, 'Executivo / Gerente');
  assert.equal(p.numFunc, 'Entre 5 e 10 funcionários');
  assert.equal(p.faturamento, 'Entre R$ 1 e 2 milhões/ano');
  assert.equal(p.tratado, 'Sim');
  assert.equal(p.investimento, 'Menos de US$ 25k');
  assert.equal(buildProfile({ n_tratado: 'nao' }).tratado, 'Não');
});

test('visibleQuestions e isVisible seguem o showIf', () => {
  assert.equal(visibleQuestions({}).length, 23);
  assert.equal(visibleQuestions({ n_empresa: 'sim' }).length, 27);
  assert.equal(visibleQuestions({ formacao: 'Mestrado' }).length, 24);
  const artes = QUESTIONS.find(q => q.id === 't_artes');
  assert.equal(isVisible(artes, { profissao: 'Artes' }), true);
  assert.equal(isVisible(artes, { profissao: 'Médico' }), false);
});
