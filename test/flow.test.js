import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canEdit, afterMessages, shouldFailOpen, milestoneBump } from '../public/js/flow.js';

test('lápis funciona durante o fluxo e no card de lead', () => {
  assert.equal(canEdit({ stage: 'flow', sending: false }), true);
  assert.equal(canEdit({ stage: 'reveal', sending: false }), true);
  assert.equal(canEdit({ stage: 'lead', sending: false }), true);
});

test('lápis bloqueado enquanto o lead está sendo enviado', () => {
  assert.equal(canEdit({ stage: 'lead', sending: true }), false);
});

test('lápis bloqueado depois do lead enviado', () => {
  assert.equal(canEdit({ stage: 'done', sending: false }), false);
});

const M = {
  after: { nome: ['Prazer! <span data-onboarding></span>O seu nome já entrou no relatório.'], t_premios: ['Vamos lá.'] },
  afterIfReportSeen: { nome: ['Prazer!'] },
};

test('depois do nome, quem ainda não abriu o relatório recebe a menção e o gatilho do dedinho', () => {
  assert.deepEqual(afterMessages(M, 'nome', false), M.after.nome);
});

test('quem já abriu o relatório recebe a versão sem a menção', () => {
  assert.deepEqual(afterMessages(M, 'nome', true), ['Prazer!']);
});

test('perguntas sem versão alternativa usam a mensagem normal ou nenhuma', () => {
  assert.deepEqual(afterMessages(M, 't_premios', true), ['Vamos lá.']);
  assert.deepEqual(afterMessages(M, 'objetivo', false), []);
});

test('falha do servidor: na 1ª tentativa ainda mostra o erro', () => {
  assert.equal(shouldFailOpen(1, 0), false);
  assert.equal(shouldFailOpen(1, 503), false);
});

test('falha do servidor: na 2ª falha de rede ou 5xx libera o diagnóstico', () => {
  assert.equal(shouldFailOpen(2, 0), true);   // rede / tempo esgotado
  assert.equal(shouldFailOpen(2, 500), true);
  assert.equal(shouldFailOpen(3, 503), true);
});

test('erro de validação (4xx) nunca libera sozinho', () => {
  assert.equal(shouldFailOpen(5, 400), false);
});

test('botão Relatório só conta marcos: badge nova e fim de bloco', () => {
  assert.equal(milestoneBump({ freshBadges: 0, blockDone: false }), 0);
  assert.equal(milestoneBump({ freshBadges: 2, blockDone: false }), 2);
  assert.equal(milestoneBump({ freshBadges: 0, blockDone: true }), 1);
  assert.equal(milestoneBump({ freshBadges: 1, blockDone: true }), 2);
});

test('depois do nome, o Lucas só cumprimenta e mantém o pulso no botão do relatório', async () => {
  const { MESSAGES } = await import('../public/js/script.js');
  const [msg] = MESSAGES.after.nome;
  assert.ok(msg.includes('data-onboarding'), 'mantém o gatilho que pulsa o botão Relatório');
  assert.ok(!/relatório/i.test(msg.replace(/<[^>]+>/g, '')), 'não fala do nome entrando no relatório');
});

test('o cumprimento depois do nome usa o tratamento (xará para quem se chama como o guia)', async () => {
  const { MESSAGES } = await import('../public/js/script.js');
  assert.ok(MESSAGES.after.nome[0].startsWith('Prazer, {tratamento}!'));
  assert.deepEqual(MESSAGES.afterIfReportSeen.nome, ['Prazer, {tratamento}!']);
});
