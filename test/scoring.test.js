import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcScore, getClass } from '../public/js/scoring.js';

// Valores medidos rodando o scoring.js original do VisaMatch (commit e16b4ab).
const cases = [
  ['EB-2 NIW', {grauFormacao:'Mestrado',niw_cartas:'Sim',niw_artigos:'Sim',niw_premios:'Sim',hab_diploma:true,hab_10anos:true,profissao:'Engenheiro',fundos:'Sim, tenho os fundos'}, 95, 'Perfil Forte','liv'],
  ['EB-2 NIW', {grauFormacao:'Bacharelado/Licenciatura concluído há menos de 5 anos',profissao:'Arquiteto',fundos:'Não tenho disponibilidade'}, -90, 'Perfil Incompatível','phoenix'],
  ['EB-1A', {eb1_premios:'Sim',eb1_midia:'Sim',eb1_contrib:'Sim',eb1_assoc:'Não possuo, mas posso obter',eb1_salario:'Não possuo, mas posso obter',eb1_artigos:'Não'}, 36, 'Perfil Moderado','liv'],
  ['O-1', {o1_premios:'Sim',o1_midia:'Sim',o1_assoc:'Não',o1_salario:'Não',o1_artigos:'Não'}, 10, 'Perfil em Desenvolvimento','phoenix'],
  ['L-1', {posicao:'Sócio / Acionista',numFunc:'Entre 11 e 50 funcionários',faturamento:'Menos de R$ 1 milhão/ano'}, 35, 'Perfil em Desenvolvimento','phoenix'],
  ['E-2', {tratado:'Não',investimento:'Acima de US$ 100 mil'}, -10, 'Perfil Incompatível','phoenix'],
  ['E-2', {tratado:'Sim',investimento:'Entre US$ 51k e US$ 100k'}, 85, 'Perfil Forte','liv'],
  ['H-1B', {}, 80, 'Perfil Forte','liv'],
  ['Family Based', {}, 80, 'Perfil Forte','liv'],
];

test('calcScore/getClass batem com o VisaMatch', () => {
  for (const [visto, p, score, label, partner] of cases) {
    const got = calcScore(visto, p);
    assert.equal(got, score, `${visto} ${JSON.stringify(p)}`);
    assert.deepEqual(getClass(got, visto), { label, partner }, `${visto} classe`);
  }
});
