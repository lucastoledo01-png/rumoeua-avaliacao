// Gera test/fixtures/paridade.json rodando cada roteiro no VisaMatch REAL (só leitura)
// e confere, roteiro a roteiro, o nosso motor contra ele.
//   node tools/paridade/gerar-fixtures.mjs            gera e compara
//   node tools/paridade/gerar-fixtures.mjs --so-comparar
// VISAMATCH_HTML aponta para outro index.html, se o repositório não for vizinho.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { ROTEIROS } from './roteiros.js';
import { rodarRoteiro, AGORA_PADRAO } from './roteiro.js';

const require = createRequire(import.meta.url);
const { rodarVisaMatch, caminhoVisaMatch } = require('./oraculo-visamatch.cjs');
const SAIDA = new URL('../../test/fixtures/paridade.json', import.meta.url);
const CAMPOS = ['profile', 'vistos', 'vistoFiltrado', 'visto', 'semPerfil', 'localScores', 'principal', 'trilha'];

const soComparar = process.argv.includes('--so-comparar');
const fixtures = {};
let falhas = 0;
for (const r of ROTEIROS) {
  const opts = { agora: AGORA_PADRAO, utms: r.utms || {} };
  let esperado;
  try {
    esperado = await rodarVisaMatch(r.respostas, opts);
  } catch (e) {
    falhas++;
    console.log(`✗ ${r.id}: VisaMatch não percorreu o roteiro: ${e.message}`);
    continue;
  }
  fixtures[r.id] = Object.fromEntries(CAMPOS.map(k => [k, esperado[k]]));
  let nosso;
  try {
    nosso = await rodarRoteiro(r.respostas, opts);
  } catch (e) {
    falhas++;
    console.log(`✗ ${r.id}: motor do VisaFit falhou: ${e.message}`);
    continue;
  }
  const dif = CAMPOS.filter(k => !isDeepStrictEqual(esperado[k], nosso[k]));
  if (dif.length) {
    falhas++;
    console.log(`✗ ${r.id}: diferença em ${dif.join(', ')}`);
    for (const k of dif) console.log(`   ${k}\n     VisaMatch: ${JSON.stringify(esperado[k])}\n     VisaFit:   ${JSON.stringify(nosso[k])}`);
  } else {
    console.log(`✓ ${r.id}: vistos ${JSON.stringify(esperado.vistos)}, principal ${esperado.principal}`);
  }
}
if (!soComparar) {
  writeFileSync(SAIDA, JSON.stringify({ fonte: caminhoVisaMatch().replace(/^.*\/visamatch\//, 'visamatch/'), agora: new Date(AGORA_PADRAO).toISOString(), roteiros: fixtures }, null, 2) + '\n');
  console.log(`\n${Object.keys(fixtures).length} fixtures gravadas em test/fixtures/paridade.json`);
}
process.exit(falhas ? 1 : 0);
