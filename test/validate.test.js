import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, isValidPhone, maskPhone, isValidEmail, formatWhatsapp } from '../public/js/validate.js';

test('normalizePhone tira +55, espaços e traços no BR', () => {
  assert.equal(normalizePhone('+55 (11) 98765-4321', 'BR'), '11987654321');
  assert.equal(normalizePhone('5511987654321', 'BR'), '11987654321');
  assert.equal(normalizePhone('(11) 98765-4321', 'BR'), '11987654321');
  // 11 dígitos começando com 55 é DDD 55 (RS), não código do país.
  assert.equal(normalizePhone('55987654321', 'BR'), '55987654321');
});

test('normalizePhone tira o 1 inicial no US', () => {
  assert.equal(normalizePhone('+1 (415) 555-0123', 'US'), '4155550123');
  assert.equal(normalizePhone('415-555-0123', 'US'), '4155550123');
});

test('isValidPhone BR', () => {
  assert.equal(isValidPhone('11987654321', 'BR'), true);
  assert.equal(isValidPhone('1133334444', 'BR'), true);
  assert.equal(isValidPhone('11887654321', 'BR'), false); // 3º dígito não é 9
  assert.equal(isValidPhone('00987654321', 'BR'), false); // DDD inválido
  assert.equal(isValidPhone('11111111111', 'BR'), false); // todos iguais
  assert.equal(isValidPhone('119876543', 'BR'), false);   // curto demais
});

test('isValidPhone US', () => {
  assert.equal(isValidPhone('4155550123', 'US'), true);
  assert.equal(isValidPhone('415555012', 'US'), false);
});

test('maskPhone', () => {
  assert.equal(maskPhone('11987654321', 'BR'), '(11) 98765-4321');
  assert.equal(maskPhone('1133334444', 'BR'), '(11) 3333-4444');
  assert.equal(maskPhone('119', 'BR'), '(11) 9');
  assert.equal(maskPhone('', 'BR'), '');
  assert.equal(maskPhone('4155550123', 'US'), '(415) 555-0123');
  assert.equal(maskPhone('4155', 'US'), '(415) 5');
});

test('isValidEmail', () => {
  assert.equal(isValidEmail('a@b.co'), true);
  assert.equal(isValidEmail('a@b'), false);
  assert.equal(isValidEmail(' a@b.co'), false);
  assert.equal(isValidEmail(''), false);
});

test('formatWhatsapp mostra o número legível na bolha do contato', () => {
  assert.equal(formatWhatsapp('+5511987654321'), '+55 (11) 98765-4321');
  assert.equal(formatWhatsapp('+14155550123'), '+1 (415) 555-0123');
});
