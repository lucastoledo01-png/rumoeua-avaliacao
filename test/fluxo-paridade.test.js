// Paridade com o VisaMatch: o mesmo roteiro de respostas tem de dar o mesmo S.profile,
// os mesmos S.vistos / S.visto e as mesmas notas.
// Os valores esperados (test/fixtures/paridade.json) foram gerados rodando o código REAL
// do VisaMatch (tools/paridade/gerar-fixtures.mjs), não o nosso motor. Se o repositório
// do VisaMatch estiver ao lado, o teste também roda o VisaMatch ao vivo e compara.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { ROTEIROS } from '../tools/paridade/roteiros.js';
import { rodarRoteiro, AGORA_PADRAO } from '../tools/paridade/roteiro.js';

const require = createRequire(import.meta.url);
const { rodarVisaMatch, existeVisaMatch } = require('../tools/paridade/oraculo-visamatch.cjs');
const FIX = JSON.parse(readFileSync(new URL('./fixtures/paridade.json', import.meta.url), 'utf8')).roteiros;
const CAMPOS = ['profile', 'vistos', 'vistoFiltrado', 'visto', 'semPerfil', 'localScores', 'principal', 'trilha'];
const roteiro = id => ROTEIROS.find(r => r.id === id);
const rodar = r => rodarRoteiro(r.respostas, { agora: AGORA_PADRAO, utms: r.utms || {} });

test('toda fixture tem roteiro e todo roteiro tem fixture', () => {
  assert.deepEqual(Object.keys(FIX).sort(), ROTEIROS.map(r => r.id).sort());
});

for (const r of ROTEIROS) {
  test(`paridade: ${r.id} (${r.descricao})`, async () => {
    const nosso = await rodar(r);
    for (const k of CAMPOS) assert.deepEqual(nosso[k], FIX[r.id][k], `${r.id}: campo ${k}`);
  });
}

// Caminhos pedidos, com o que se espera de cada um (conferido lendo o código do VisaMatch).
const CASOS = {
  'EB-2 NIW profissional': ['niw-profissional', { vistos: ['EB-2 NIW', 'EB-1A'], principal: 'EB-2 NIW' }],
  'EB-1A': ['eb1a-com-l1-e-e2', { vistoFiltrado: 'EB-1A' }],
  'O-1': ['o1-direto-sem-gc', { vistos: ['O-1'], localScores: { 'O-1': 85 } }], // 10 + 7×15 − 3×10
  'L-1 transferência': ['l1-transferencia', { vistos: ['L-1'], localScores: { 'L-1': 100 } }],
  'L-1 expansão': ['l1-expansao-ampliada-gc-nao-elegivel', { principal: 'L-1' }],
  'E-2 com tratado': ['e2-com-tratado-curto', { vistos: ['E-2'], localScores: { 'E-2': 100 } }], // 50 + 40 + 10
  'E-2 sem tratado': ['e2-sem-tratado-l1-o1-gc', { vistos: ['L-1', 'O-1', 'EB-2 NIW'] }],
  'Family Based casamento': ['family-casamento', { vistos: ['Family Based'], localScores: { 'Family Based': 80 } }],
  'Family Based filho maior de 21': ['family-filho-maior', { vistos: ['Family Based', 'O-1'] }],
  'Family Based pai ou mãe': ['family-pais', { vistos: ['Family Based'] }],
  'Family Based F2A': ['family-f2a-ciente', { vistos: ['Family Based'] }],
  'Family Based nenhum dos casos': ['family-f2a-outras-depois-nenhum', { vistos: ['EB-2 NIW', 'EB-1A'] }],
  'H-1B': ['h1b-direto', { vistos: ['H-1B'], localScores: { 'H-1B': 50 } }],
  'Não tenho certeza': ['nao-sei-doutorado', { vistos: ['EB-2 NIW', 'EB-1A'] }],
  'off-ramp sem perfil': ['nao-sei-sem-perfil', { vistos: [], semPerfil: true, principal: 'Perfil em Desenvolvimento' }],
  'família → trabalho': ['family-filho-maior', { principal: 'O-1' }],
  'trabalho → Green Card': ['o1-trabalho-para-gc', { vistos: ['O-1', 'EB-2 NIW', 'EB-1A'] }],
  'Green Card não elegível': ['o1-fraco-gc-nao-elegivel', { vistos: ['EB-1A'] }],
};
for (const [nome, [id, esperado]] of Object.entries(CASOS)) {
  test(`caminho ${nome}`, async () => {
    const nosso = await rodar(roteiro(id));
    for (const [k, v] of Object.entries(esperado)) assert.deepEqual(nosso[k], v, `${nome}: ${k}`);
  });
}

test('caminhos cruzados passam pelos gates', () => {
  assert.ok(FIX['o1-trabalho-para-gc'].trilha.includes('gate_work_para_gc'));
  assert.ok(FIX['o1-trabalho-para-gc'].trilha.includes('path_prof_formacao'));
  assert.ok(FIX['family-filho-maior'].trilha.includes('gate_family_para_work'));
  assert.ok(FIX['family-filho-maior'].trilha.includes('sc_o1_1'));
  assert.ok(FIX['o1-fraco-gc-nao-elegivel'].trilha.includes('gate_work_para_gc'));
  assert.equal(FIX['o1-fraco-gc-nao-elegivel'].profile._step_atual, 'resultado');
});

const VIVO = existeVisaMatch();
test('paridade ao vivo com o VisaMatch vizinho', { skip: !VIVO && 'repositório visamatch não encontrado' }, async () => {
  for (const r of ROTEIROS) {
    const opts = { agora: AGORA_PADRAO, utms: r.utms || {} };
    const [deles, nosso] = await Promise.all([rodarVisaMatch(r.respostas, opts), rodarRoteiro(r.respostas, opts)]);
    for (const k of CAMPOS) assert.deepEqual(nosso[k], deles[k], `${r.id}: campo ${k}`);
  }
});
