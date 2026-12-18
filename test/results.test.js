import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VISAS, computeResults, scoreDeltas, BADGES, unlockedBadges, computeDiagnosis, PENDING } from '../public/js/results.js';

const NIW_STRONG = {
  nome: 'Ana', formacao: 'Mestrado', profissao: 'Engenheiro', v_fundos: 'Sim, tenho os fundos',
  t_premios: 'B', t_artigos: 'B', c_cartas: 'sim',
};

const ALL_NO = {
  nome: 'Rui', objetivo: 'explorar', profissao: 'Outra',
  formacao: 'Sem formação acadêmica e sem 10 anos de experiência',
  t_premios: 'D', t_assoc: 'D', t_midia: 'D', t_avaliador: 'D', t_contrib: 'D', t_lideranca: 'D', t_salario: 'D', t_artigos: 'D',
  c_cartas: 'nao', c_pesquisa: 'nao', c_palestras: 'nao', c_cursos: 'nao', c_licenca: 'nao', c_habilidades: ['nenhum'],
  n_empresa: 'nao', n_tratado: 'nao', v_familia: 'nao', v_oferta: 'nao', v_fundos: 'Não tenho disponibilidade',
};

const find = (res, visto) => res.visas.find(v => v.visto === visto);

test('VISAS segue a ordem de desempate e os grupos', () => {
  assert.deepEqual(VISAS.map(v => v.visto), ['EB-2 NIW', 'EB-1A', 'O-1', 'L-1', 'E-2', 'H-1B', 'Family Based']);
  assert.deepEqual(VISAS.filter(v => v.group === 'greencard').map(v => v.visto), ['EB-2 NIW', 'EB-1A', 'Family Based']);
  assert.equal(VISAS.find(v => v.visto === 'EB-2 NIW').title, 'Profissional de Interesse Nacional');
});

test('perfil NIW forte vira top EB-2 NIW', () => {
  const res = computeResults(NIW_STRONG);
  assert.equal(res.top.visto, 'EB-2 NIW');
  assert.equal(res.top.label, 'Perfil Forte');
  assert.equal(res.top.partner, 'liv');
  assert.equal(res.top.raw, 89);
});

test('H-1B sem oferta não se aplica e não vira top, mesmo com raw 50', () => {
  const res = computeResults({ v_oferta: 'nao' });
  const h1b = find(res, 'H-1B');
  assert.equal(h1b.raw, 50);
  assert.equal(h1b.applicable, false);
  assert.equal(h1b.score, 0);
  assert.equal(h1b.label, 'Não se aplica');
  assert.equal(h1b.partner, null);
  assert.notEqual(res.top?.visto, 'H-1B');
});

test('desempate segue a ordem', () => {
  // NIW: 35 + 5 + 40 = 80; Family: 80. NIW vem antes em VISAS.
  const tie = { formacao: 'Mestrado', profissao: 'Engenheiro', v_fundos: 'Sim, tenho os fundos', v_oferta: 'sim', v_familia: 'sim' };
  assert.equal(find(computeResults(tie), 'EB-2 NIW').raw, 80);
  assert.equal(computeResults(tie).top.visto, 'EB-2 NIW');
  // Sem o NIW na disputa, Family (80) ganha do H-1B (50).
  const tie2 = { ...tie, formacao: 'Doutorado', v_fundos: 'Não tenho disponibilidade' };
  assert.equal(computeResults(tie2).top.visto, 'Family Based');
});

test('nota 0 conta como compatível (regra do VisaMatch): com tudo Não, o caminho é o EB-1A com 0', () => {
  const res = computeResults(ALL_NO);
  assert.equal(res.top.visto, 'EB-1A');
  assert.equal(res.top.raw, 0);
  for (const v of res.visas) assert.equal(v.score, 0, v.visto);
});

test('EB-1A usa a mesma escala dos outros vistos e o parceiro pelos critérios', () => {
  const res = computeResults({ ...ALL_NO, t_premios: 'C', t_assoc: 'C' }); // EB-1A raw 6
  assert.equal(find(res, 'EB-1A').raw, 6);
  assert.equal(find(res, 'EB-1A').label, 'Perfil em Desenvolvimento');
  assert.equal(find(res, 'EB-1A').classificacao, 'Em Desenvolvimento');
  assert.equal(res.top.visto, 'EB-1A');
  const tres = computeResults({ ...ALL_NO, t_premios: 'A', t_midia: 'A', t_contrib: 'A' }); // 30, 3 em Sim
  assert.equal(find(tres, 'EB-1A').partner, 'liv');
});

test('L-1 sem 1 ano na empresa fica Incompatível', () => {
  const base = { n_empresa: 'sim', n_posicao: 'Sócio / Acionista', n_funcionarios: 'Mais de 50 funcionários', n_faturamento: 'Acima de R$ 5 milhões/ano' };
  assert.equal(find(computeResults({ ...base, n_um_ano: 'sim' }), 'L-1').score, 100);
  const nao = find(computeResults({ ...base, n_um_ano: 'nao' }), 'L-1');
  assert.equal(nao.raw, -50);
  assert.equal(nao.label, 'Perfil Incompatível');
});

test('score fica entre 0 e 100', () => {
  for (const answers of [{}, NIW_STRONG, ALL_NO, { n_tratado: 'sim', n_investimento: 'Acima de US$ 100 mil' }]) {
    for (const v of computeResults(answers).visas) {
      assert.ok(v.score >= 0 && v.score <= 100, `${v.visto} ${v.score}`);
      if (v.applicable) assert.equal(v.score, Math.max(0, Math.min(100, v.raw)));
    }
  }
});

test('scoreDeltas devolve só positivos, máx 2, ordenados', () => {
  const mk = scores => Object.entries(scores).map(([visto, score]) => ({ visto, score }));
  const prev = mk({ 'EB-2 NIW': 10, 'EB-1A': 10, 'O-1': 10, 'E-2': 50 });
  const next = mk({ 'EB-2 NIW': 13, 'EB-1A': 30, 'O-1': 25, 'E-2': 20 });
  assert.deepEqual(scoreDeltas(prev, next), [{ visto: 'EB-1A', delta: 20 }, { visto: 'O-1', delta: 15 }]);
  assert.deepEqual(scoreDeltas(next, next), []);
});

test('BADGES tem 23 itens com ids únicos em kebab-case', () => {
  assert.equal(BADGES.length, 23);
  const ids = BADGES.map(b => b.id);
  assert.equal(new Set(ids).size, 23);
  for (const b of BADGES) {
    assert.match(b.id, /^[a-z]+(-[a-z]+)*$/);
    assert.ok(b.icon && b.name && b.blurb && b.group, b.id);
  }
});

const badgesFor = answers => unlockedBadges(answers, computeResults(answers));

test('badge mestre com formacao Mestrado', () => {
  assert.ok(badgesFor({ formacao: 'Mestrado' }).includes('mestre'));
  assert.ok(!badgesFor({ formacao: 'Doutorado' }).includes('mestre'));
  assert.ok(badgesFor({ formacao: 'Doutorado' }).includes('doutor'));
});

test('badge na-midia com t_midia A ou B', () => {
  assert.ok(badgesFor({ t_midia: 'A' }).includes('na-midia'));
  assert.ok(badgesFor({ t_midia: 'B' }).includes('na-midia'));
  assert.ok(!badgesFor({ t_midia: 'C' }).includes('na-midia'));
});

test('badge multiplos-caminhos com 3+ vistos ≥40', () => {
  // NIW 80, H-1B 80, Family 80.
  const three = { formacao: 'Mestrado', profissao: 'Engenheiro', v_fundos: 'Sim, tenho os fundos', v_oferta: 'sim', v_familia: 'sim' };
  assert.ok(badgesFor(three).includes('multiplos-caminhos'));
  assert.ok(!badgesFor({ ...three, v_familia: 'nao' }).includes('multiplos-caminhos'));
});

test('badge talento-extraordinario com EB-1A raw ≥50', () => {
  const five = { t_premios: 'A', t_assoc: 'A', t_midia: 'A', t_avaliador: 'A', t_contrib: 'A' };
  assert.ok(badgesFor(five).includes('talento-extraordinario'));
  assert.ok(!badgesFor({ ...five, t_contrib: 'B' }).includes('talento-extraordinario'));
});

test('badges ignoram respostas de perguntas ocultas', () => {
  const hidden = { n_tratado: 'nao', n_investimento: 'Acima de US$ 100 mil', n_empresa: 'nao', n_posicao: 'Fundador / Empreendedor' };
  const b = badgesFor(hidden);
  assert.ok(!b.includes('investidor'));
  assert.ok(!b.includes('empresario'));
});

test('alerta de graduação <5 anos', () => {
  const d = computeDiagnosis({ formacao: 'Bacharelado/Licenciatura concluído há menos de 5 anos' }, computeResults({}));
  assert.ok(d.alertas.some(a => a.includes('5 anos')));
});

test('alerta E-2 sem tratado', () => {
  const answers = { n_tratado: 'nao' };
  const d = computeDiagnosis(answers, computeResults(answers));
  assert.ok(d.alertas.some(a => a.includes('Brasil não tem tratado E-2')));
});

test('alerta EB-1A com <3 critérios A', () => {
  const two = { t_premios: 'A', t_midia: 'A' };
  assert.ok(computeDiagnosis(two, computeResults(two)).alertas.some(a => a.includes('EB-1A')));
  const three = { ...two, t_contrib: 'A' };
  assert.ok(!computeDiagnosis(three, computeResults(three)).alertas.some(a => a.includes('EB-1A')));
});

test('alerta de fundos indisponíveis', () => {
  const answers = { v_fundos: 'Não tenho disponibilidade' };
  const d = computeDiagnosis(answers, computeResults(answers));
  assert.ok(d.alertas.some(a => a.toLowerCase().includes('recursos')));
});

test('alertas de H-1B e Family só quando se aplicam', () => {
  const yes = { v_oferta: 'sim', v_familia: 'sim' };
  const d = computeDiagnosis(yes, computeResults(yes));
  assert.ok(d.alertas.some(a => a.includes('sorteio')));
  assert.ok(d.alertas.some(a => a.includes('espera')));
  const no = computeDiagnosis({}, computeResults({}));
  assert.ok(!no.alertas.some(a => a.includes('sorteio') || a.includes('espera')));
});

test('fortes lista respostas A/sim, podeObter lista C/consigo, lacunas lista D/nao relevantes ao top, todas ≤5', () => {
  const answers = {
    ...NIW_STRONG,
    t_premios: 'A', t_assoc: 'C', t_midia: 'D', t_contrib: 'D',
    c_pesquisa: 'consigo', c_palestras: 'nao', c_cursos: 'sim', c_licenca: 'sim',
    n_empresa: 'nao',
  };
  const results = computeResults(answers);
  assert.equal(results.top.visto, 'EB-2 NIW');
  const d = computeDiagnosis(answers, results);
  assert.ok(d.fortes.some(s => s.startsWith('Prêmios')));
  assert.ok(d.fortes.some(s => s.startsWith('Cartas de recomendação')));
  assert.ok(d.podeObter.some(s => s.startsWith('Associações')));
  assert.ok(d.podeObter.some(s => s.startsWith('Pesquisa')));
  assert.ok(d.lacunas.some(s => s.startsWith('Mídia')));
  assert.ok(d.lacunas.some(s => s.startsWith('Palestras')));
  // t_contrib não pesa no NIW e n_empresa não pesa no NIW.
  assert.ok(!d.lacunas.some(s => s.startsWith('Contribuição original')));
  assert.ok(!d.lacunas.some(s => s.startsWith('Empresa')));
  for (const k of ['fortes', 'lacunas', 'podeObter', 'alertas']) assert.ok(d[k].length <= 5, k);
});

test('tier B relevante ao top conta como ponto forte', () => {
  // NIW_STRONG: t_premios B e t_artigos B dão crédito cheio no NIW, que é o top.
  const d = computeDiagnosis(NIW_STRONG, computeResults(NIW_STRONG));
  assert.ok(d.fortes.some(s => s.startsWith('Prêmios')), d.fortes.join(' / '));
  assert.ok(d.fortes.some(s => s.startsWith('Artigos')), d.fortes.join(' / '));
});

test('tier B fora do top não entra como ponto forte', () => {
  const answers = { ...NIW_STRONG, t_contrib: 'B' }; // contribuição não pesa no NIW
  const d = computeDiagnosis(answers, computeResults(answers));
  assert.equal(computeResults(answers).top.visto, 'EB-2 NIW');
  assert.ok(!d.fortes.some(s => s.startsWith('Contribuição original')));
});

test('diagnóstico não quebra com top nulo', () => {
  const d = computeDiagnosis(ALL_NO, computeResults(ALL_NO));
  assert.equal(d.fortes.length, 0);
  assert.ok(d.lacunas.length > 0 && d.lacunas.length <= 5);
  assert.ok(d.alertas.length <= 5);
});

// Sem nenhuma resposta que pese num visto, ele não tem nota nem veredito ainda.
test('só com o nome respondido, todos os vistos ficam aguardando, com nota 0 e sem caminho', () => {
  const res = computeResults({ nome: 'Ana' });
  for (const v of res.visas) {
    assert.equal(v.label, PENDING, v.visto);
    assert.equal(v.score, 0, v.visto);
    assert.equal(v.pending, true, v.visto);
    assert.equal(v.partner, null, v.visto);
  }
  assert.equal(res.top, null);
});

test('O-1 e EB-1A só ganham nota depois do primeiro critério de talento', () => {
  assert.equal(find(computeResults({ objetivo: 'trabalhar', profissao: 'Engenheiro' }), 'O-1').label, PENDING);
  const res = computeResults({ t_premios: 'A' });
  assert.equal(find(res, 'O-1').score, 25);
  assert.equal(find(res, 'O-1').label, 'Perfil em Desenvolvimento');
  assert.equal(find(res, 'EB-1A').score, 10);
});

test('NIW começa a contar na área ou na formação', () => {
  assert.equal(find(computeResults({ nome: 'Ana', objetivo: 'trabalhar' }), 'EB-2 NIW').label, PENDING);
  assert.equal(find(computeResults({ profissao: 'Engenheiro' }), 'EB-2 NIW').score, 5);
});

test('E-2 fica aguardando até a pergunta do tratado', () => {
  assert.equal(find(computeResults({ t_premios: 'A' }), 'E-2').label, PENDING);
  assert.equal(find(computeResults({ n_tratado: 'nao' }), 'E-2').label, 'Perfil Incompatível');
});

test('L-1, H-1B e Family ficam aguardando até a pergunta deles; com Não, não se aplicam', () => {
  const before = computeResults({ t_premios: 'A' });
  for (const v of ['L-1', 'H-1B', 'Family Based']) assert.equal(find(before, v).label, PENDING, v);
  const after = computeResults({ n_empresa: 'nao', v_oferta: 'nao', v_familia: 'nao' });
  for (const v of ['L-1', 'H-1B', 'Family Based']) assert.equal(find(after, v).label, 'Não se aplica', v);
});

test('visto aguardando não conta para badges de nota', () => {
  // H-1B tem raw 80 fixo, mas sem a pergunta da oferta não pode acender Perfil Forte.
  assert.ok(!unlockedBadges({ nome: 'Ana' }, computeResults({ nome: 'Ana' })).includes('perfil-forte'));
});

test('scoreDeltas ignora visto que acabou de entrar na análise (não credita a resposta errada)', () => {
  const prev = [{ visto: 'EB-2 NIW', score: 0, applicable: false }, { visto: 'H-1B', score: 30, applicable: true }];
  const next = [{ visto: 'EB-2 NIW', score: 20, applicable: true }, { visto: 'H-1B', score: 30, applicable: true }];
  assert.deepEqual(scoreDeltas(prev, next), []);
  const depois = [{ visto: 'EB-2 NIW', score: 35, applicable: true }, { visto: 'H-1B', score: 30, applicable: true }];
  assert.deepEqual(scoreDeltas(next, depois), [{ visto: 'EB-2 NIW', delta: 15 }]);
});
