import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canEdit } from '../public/js/flow.js';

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
