import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureUtms, UTM_STORAGE_KEY } from '../public/js/utm.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('captura as 7 chaves do VisaMatch e ignora outras', () => {
  const s = mem();
  const got = captureUtms('?utm_source=instagram&utm_affiliatename=rumoeua&utm_affiliatetype=internal&utm_x=1&gclid=2', s);
  assert.deepEqual(got, { utm_source: 'instagram', utm_affiliatetype: 'internal', utm_affiliatename: 'rumoeua' });
  assert.deepEqual(JSON.parse(s.getItem(UTM_STORAGE_KEY)), got);
});

test('sem UTM na URL, usa a última salva; UTM nova substitui', () => {
  const s = mem();
  captureUtms('?utm_source=facebook&utm_medium=bio', s);
  assert.deepEqual(captureUtms('', s), { utm_source: 'facebook', utm_medium: 'bio' });
  assert.deepEqual(captureUtms('?utm_source=youtube', s), { utm_source: 'youtube' });
  assert.deepEqual(captureUtms('', null), {});
});

test('utm: affiliate_type e affiliate_name sem prefixo viram utm_affiliatetype/utm_affiliatename', async () => {
  const { captureUtms } = await import('../public/js/utm.js');
  const r = captureUtms('?utm_source=instagram&affiliate_type=internal&affiliate_name=rumoeua', null);
  assert.equal(r.utm_affiliatetype, 'internal');
  assert.equal(r.utm_affiliatename, 'rumoeua');
});
