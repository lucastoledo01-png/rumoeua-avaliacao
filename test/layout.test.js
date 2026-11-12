import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overlapArea, pickToastPosition } from '../public/js/layout.js';

// Celular 375×812: opções no pé da tela; toast pode ir no topo (abaixo das abas) ou no pé.
const TOP = { left: 12, right: 363, top: 121, bottom: 181 };
const BOTTOM = { left: 12, right: 363, top: 740, bottom: 800 };

test('overlapArea mede a interseção e dá 0 sem contato', () => {
  assert.equal(overlapArea({ left: 0, right: 10, top: 0, bottom: 10 }, { left: 5, right: 15, top: 5, bottom: 15 }), 25);
  assert.equal(overlapArea({ left: 0, right: 10, top: 0, bottom: 10 }, { left: 20, right: 30, top: 0, bottom: 10 }), 0);
});

test('toast sai de cima das opções quando elas estão no pé da tela', () => {
  const answer = { left: 16, right: 359, top: 520, bottom: 800 };
  assert.equal(pickToastPosition(answer, { top: TOP, bottom: BOTTOM }, 'bottom'), 'top');
});

test('toast desce quando as opções estão no topo', () => {
  const answer = { left: 16, right: 359, top: 110, bottom: 600 };
  assert.equal(pickToastPosition(answer, { top: TOP, bottom: BOTTOM }, 'top'), 'bottom');
});

test('sem conflito, mantém a posição padrão', () => {
  const answer = { left: 16, right: 359, top: 300, bottom: 600 };
  assert.equal(pickToastPosition(answer, { top: TOP, bottom: BOTTOM }, 'bottom'), 'bottom');
  assert.equal(pickToastPosition(answer, { top: TOP, bottom: BOTTOM }, 'top'), 'top');
});

test('se as duas posições cobrem, fica na que cobre menos', () => {
  const answer = { left: 16, right: 359, top: 150, bottom: 760 }; // cobre 31px do topo, 20px do pé
  assert.equal(pickToastPosition(answer, { top: TOP, bottom: BOTTOM }, 'top'), 'bottom');
});

test('sem pergunta aberta, usa o padrão', () => {
  assert.equal(pickToastPosition(null, { top: TOP, bottom: BOTTOM }, 'bottom'), 'bottom');
});
