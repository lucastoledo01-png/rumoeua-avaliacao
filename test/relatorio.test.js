import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeResults, computeDiagnosis, computeNextLevel, computePlanB } from '../public/js/results.js';
import { ACTIONS } from '../public/js/script.js';
import { buildWhatsappText, whatsappLink } from '../public/js/whatsapp.js';
import { lockBlur } from '../public/js/report.js';

const NIW_MID = {
  nome: 'Maria Souza', objetivo: 'trabalhar', profissao: 'Dentista', formacao: 'Bacharelado/Licenciatura concluído há mais de 5 anos',
  t_premios: 'D', t_assoc: 'C', t_midia: 'D', t_avaliador: 'D', t_contrib: 'D', t_lideranca: 'D', t_salario: 'C', t_artigos: 'D',
  c_cartas: 'nao', c_pesquisa: 'consigo', c_palestras: 'sim', c_cursos: 'sim', c_licenca: 'sim', c_habilidades: ['diploma'],
  n_empresa: 'nao', n_tratado: 'nao', v_familia: 'nao', v_oferta: 'nao', v_fundos: 'Sim, tenho os fundos',
};

test('próximo nível: só sobe nota, máx 3, ordenado pelo ganho, com ação', () => {
  const res = computeResults(NIW_MID);
  const levels = computeNextLevel(NIW_MID, res);
  assert.ok(res.top, 'tem caminho');
  assert.ok(levels.length > 0 && levels.length <= 3);
  for (const l of levels) {
    assert.equal(l.visto, res.top.visto);
    assert.equal(l.de, res.top.score);
    assert.ok(l.para > l.de);
    assert.equal(l.acao, ACTIONS[l.id]);
    // o número vem do mesmo cálculo: refazer dá a mesma nota
    const best = l.id.startsWith('t_') ? 'A' : 'sim';
    assert.equal(computeResults({ ...NIW_MID, [l.id]: best }).visas.find(v => v.visto === l.visto).score, l.para);
  }
  const ganhos = levels.map(l => l.para - l.de);
  assert.deepEqual(ganhos, [...ganhos].sort((a, b) => b - a));
});

test('próximo nível nunca mexe em família, oferta, empresa ou tratado', () => {
  const levels = computeNextLevel(NIW_MID, computeResults(NIW_MID));
  assert.ok(levels.every(l => /^(t_|c_)/.test(l.id) && l.id !== 'c_habilidades'));
});

test('próximo nível vazio sem caminho', () => {
  const none = { v_oferta: 'nao' };
  assert.deepEqual(computeNextLevel(none, computeResults(none)), []);
});

test('plano B é outro visto aplicável e não incompatível', () => {
  const res = computeResults(NIW_MID);
  const b = computePlanB(res);
  if (b) {
    assert.notEqual(b.visto, res.top.visto);
    assert.notEqual(b.label, 'Perfil Incompatível');
  }
  const d = computeDiagnosis(NIW_MID, res);
  assert.deepEqual(d.planoB, b);
  assert.ok(Array.isArray(d.proximoNivel));
});

test('mensagem do WhatsApp leva nome, área, caminho, nota e pedido', () => {
  const res = computeResults(NIW_MID);
  const diag = computeDiagnosis(NIW_MID, res);
  const txt = buildWhatsappText({ answers: NIW_MID, results: res, diagnosis: diag, brand: 'RumoEUA' });
  assert.match(txt, /Meu nome é Maria Souza\./);
  assert.match(txt, /Odontologia/);
  assert.ok(txt.includes(`o meu caminho foi o ${res.top.visto}`));
  assert.ok(txt.includes(`nota ${res.top.score}`));
  assert.match(txt, /avaliação do RumoEUA/);
  assert.match(txt, /Gostaria de iniciar o meu processo imigratório\.$/);
  assert.ok(txt.split('\n').length <= 6);
  assert.ok(!txt.includes(':', txt.indexOf('Pontos fortes: ') + 15), 'pontos fortes sem o detalhe da resposta');
});

test('mensagem do WhatsApp sem caminho e sem nome', () => {
  const txt = buildWhatsappText({ answers: {}, results: { top: null }, diagnosis: {} });
  assert.equal(txt, 'Olá!\nFiz a avaliação do RumoEUA e ainda não tenho um visto compatível.\nGostaria de iniciar o meu processo imigratório.');
});

test('link do WhatsApp: só dígitos e texto codificado; vazio sem número', () => {
  assert.equal(whatsappLink('+1 (205) 401-5605', 'Olá! a&b'), 'https://wa.me/12054015605?text=Ol%C3%A1!%20a%26b');
  assert.equal(whatsappLink('', 'x'), '');
});

test('borrão do relatório cai com o progresso e nunca fica fraco', () => {
  assert.equal(lockBlur(0), 10);
  assert.equal(lockBlur(1), 6);
  assert.equal(lockBlur(2), 6);
  assert.ok(lockBlur(0.5) < 10 && lockBlur(0.5) > 6);
});
