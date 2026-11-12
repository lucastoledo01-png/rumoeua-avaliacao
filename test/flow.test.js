import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canEdit, afterMessages } from '../public/js/flow.js';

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
