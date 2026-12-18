import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcScore, getClass, parceiroDoVisto } from '../public/js/scoring.js';

// Valores do calcScore de support-liv/visamatch frontend/index.html @ 4cbc9ba (18/12/2026).
const cases = [
  ['EB-2 NIW', {grauFormacao:'Mestrado',niw_cartas:'Sim',niw_artigos:'Sim',niw_premios:'Sim',hab_diploma:true,hab_10anos:true,profissao:'Engenheiro',fundos:'Sim, tenho os fundos'}, 95, 'Alta'],
  ['EB-2 NIW', {grauFormacao:'Mestrado',profissao:'Engenheiro',fundos:'Sim, tenho os fundos',areaAtuacaoFormacaoCod:'direct'}, 85, 'Alta'],
  ['EB-2 NIW', {grauFormacao:'Mestrado',profissao:'Engenheiro',fundos:'Sim, tenho os fundos',areaAtuacaoFormacaoCod:'different'}, 70, 'Alta'],
  ['EB-2 NIW', {grauFormacao:'Mestrado',profissao:'Engenheiro',fundos:'Sim, tenho os fundos',areaAtuacaoFormacaoCod:'partial'}, 80, 'Alta'],
  ['EB-2 NIW', {grauFormacao:'Bacharelado/Licenciatura concluído há menos de 5 anos',profissao:'Arquiteto',fundos:'Não tenho disponibilidade'}, -90, 'Incompatível'],
  ['EB-2 NIW', {grauFormacao:'Ensino Médio / Sem Formação Superior',fundos:'Sim, tenho os fundos'}, 40, 'Moderada'],
  ['EB-1A', {eb1_premios:'Sim',eb1_midia:'Sim',eb1_contrib:'Sim',eb1_assoc:'Não possuo, mas posso obter',eb1_salario:'Não possuo, mas posso obter',eb1_artigos:'Não'}, 36, 'Em Desenvolvimento'],
  ['O-1', {o1_premios:'Sim',o1_midia:'Sim',o1_assoc:'Não',o1_salario:'Não',o1_artigos:'Não'}, 10, 'Em Desenvolvimento'],
  ['L-1', {posicao:'Sócio / Acionista',numFunc:'Entre 11 e 50 funcionários',faturamento:'Menos de R$ 1 milhão/ano'}, 35, 'Em Desenvolvimento'],
  ['L-1', {posicao:'Sócio / Acionista',numFunc:'Mais de 50 funcionários',faturamento:'Acima de R$ 5 milhões/ano',l1UmAno:'Sim'}, 100, 'Alta'],
  ['L-1', {posicao:'Sócio / Acionista',numFunc:'Mais de 50 funcionários',faturamento:'Acima de R$ 5 milhões/ano',l1UmAno:'Não'}, -50, 'Incompatível'],
  ['E-2', {tratado:'Não',investimento:'Acima de US$ 100 mil'}, -10, 'Incompatível'],
  ['E-2', {tratado:'Sim',investimento:'Entre US$ 51k e US$ 100k'}, 85, 'Alta'],
  ['H-1B', {}, 50, 'Moderada'],
  ['Family Based', {}, 80, 'Alta'],
];

test('calcScore/getClass batem com o VisaMatch', () => {
  for (const [visto, p, score, classificacao] of cases) {
    const got = calcScore(visto, p);
    assert.equal(got, score, `${visto} ${JSON.stringify(p)}`);
    assert.equal(getClass(got, visto).classificacao, classificacao, `${visto} classe`);
  }
});

test('escala única 70/40/0 e rótulo do VisaFit', () => {
  assert.deepEqual(getClass(70, 'EB-1A'), { classificacao: 'Alta', label: 'Perfil Forte', partner: 'liv' });
  assert.deepEqual(getClass(40, 'O-1'), { classificacao: 'Moderada', label: 'Perfil Moderado', partner: 'liv' });
  assert.deepEqual(getClass(0, 'EB-1A'), { classificacao: 'Em Desenvolvimento', label: 'Perfil em Desenvolvimento', partner: 'phoenix' });
  assert.deepEqual(getClass(-1, 'E-2'), { classificacao: 'Incompatível', label: 'Perfil Incompatível', partner: 'phoenix' });
});

test('parceiro: EB-1A vai para a LIV com 3 critérios em Sim, mesmo com nota baixa', () => {
  const tres = { eb1_premios: 'Sim', eb1_midia: 'Sim', eb1_contrib: 'Sim' };
  assert.equal(parceiroDoVisto('EB-1A', 'Em Desenvolvimento', tres), 'liv');
  assert.equal(parceiroDoVisto('EB-1A', 'Alta', { eb1_premios: 'Sim' }), 'phoenix');
  assert.equal(parceiroDoVisto('O-1', 'Moderada', {}), 'liv');
  assert.equal(parceiroDoVisto('O-1', 'Em Desenvolvimento', {}), 'phoenix');
});
