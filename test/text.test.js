import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, firstName, interpolate, cleanName, tratamento } from '../public/js/text.js';

test('interpolate escapa o nome', () => {
  const out = interpolate('Oi, {nome}', { nome: '<b>Ana</b>' });
  assert.ok(!out.includes('<b>'));
  assert.equal(out, 'Oi, &lt;b&gt;Ana&lt;/b&gt;');
});

test('interpolate troca vários placeholders e mantém os desconhecidos', () => {
  assert.equal(interpolate('{nome}: {n} no {visto} {x}', { nome: 'Ana', n: 5, visto: 'O-1' }), 'Ana: 5 no O-1 {x}');
});

test('escapeHtml cobre & < > " \'', () => {
  assert.equal(escapeHtml(`a&b<c>"d"'e'`), 'a&amp;b&lt;c&gt;&quot;d&quot;&#39;e&#39;');
});

test('firstName apara e pega a 1ª palavra', () => {
  assert.equal(firstName('   Ana   Maria  Souza '), 'Ana');
  assert.equal(firstName(''), '');
});

test('cleanName apara, junta espaços e limita a 60 caracteres', () => {
  assert.equal(cleanName('  Ana    Maria  '), 'Ana Maria');
  assert.equal(cleanName('x'.repeat(80)).length, 60);
});

test('tratamento: quem tem o mesmo nome do guia vira xará', () => {
  assert.equal(tratamento('Lucas', 'Lucas'), 'xará');
  assert.equal(tratamento('  lucas toledo ', 'Lucas'), 'xará');
  assert.equal(tratamento('LÚCAS', 'Lucas'), 'xará');
});

test('tratamento: os demais nomes continuam pelo primeiro nome', () => {
  assert.equal(tratamento('Ana Maria', 'Lucas'), 'Ana');
  assert.equal(tratamento('Lucio', 'Lucas'), 'Lucio');
  assert.equal(tratamento('Luana', 'Lucas'), 'Luana');
  assert.equal(tratamento('', 'Lucas'), '');
});

test('xará para variações do nome do guia (Lucas)', () => {
  for (const n of ['Lucas Toledo', 'lukas silva', 'Lucasss Souza', 'Lucass Lima', 'Luca Rossi', 'Lucca Melo', 'LUCCAS Dias', 'Lúcas Pires'])
    assert.equal(tratamento(n, 'Lucas'), 'xará', n);
  for (const n of ['Lucia Alves', 'Luciana Reis', 'Lucio Neto', 'Ana Lucas', 'Luiz Souza'])
    assert.notEqual(tratamento(n, 'Lucas'), 'xará', n);
});
