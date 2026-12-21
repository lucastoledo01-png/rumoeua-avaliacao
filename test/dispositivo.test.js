import test from 'node:test';
import assert from 'node:assert/strict';
import { dispositivoDe } from '../server/index.js';

test('dispositivo: informado pela página ou deduzido do navegador', () => {
  assert.equal(dispositivoDe('tablet', 'qualquer'), 'tablet');
  assert.equal(dispositivoDe('hack', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148'), 'celular');
  assert.equal(dispositivoDe(undefined, 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Safari/537.36'), 'tablet');
  assert.equal(dispositivoDe(undefined, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), 'computador');
  assert.equal(dispositivoDe(undefined, ''), null);
});
