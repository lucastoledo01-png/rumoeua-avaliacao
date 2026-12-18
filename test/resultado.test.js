// Relatório a partir do perfil do fluxo (public/js/resultado.js): o "Seu caminho" é o
// visto principal do VisaMatch e nada fora dos vistos filtrados aparece como compatível.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROTEIROS } from '../tools/paridade/roteiros.js';
import { rodarRoteiro, AGORA_PADRAO } from '../tools/paridade/roteiro.js';
import { notasDoPerfil, badgesDoPerfil, diagnosticoDoPerfil, textoWhatsapp, camposDoPerfil } from '../public/js/resultado.js';
import { BADGES } from '../public/js/results.js';

async function fimDe(r) {
  const x = await rodarRoteiro(r.respostas, { agora: AGORA_PADRAO, utms: r.utms || {} });
  return { x, S: x.fluxo.S, final: x.final };
}

for (const r of ROTEIROS) {
  test(`relatório: ${r.id}`, async () => {
    const { x, S, final } = await fimDe(r);
    const notas = notasDoPerfil(S, final);
    if (x.semPerfil) assert.equal(notas.top, null);
    else assert.equal(notas.top.visto, x.principal);
    for (const v of notas.visas) assert.equal(v.applicable, x.vistos.includes(v.visto), `${v.visto} compatível?`);
    const badges = badgesDoPerfil(S, notas);
    for (const id of badges) assert.ok(BADGES.some(b => b.id === id));
    const diag = diagnosticoDoPerfil(S, { final, ...notas });
    if (diag.planoB) assert.notEqual(diag.planoB.visto, notas.top?.visto);
    for (const l of diag.proximoNivel) assert.ok(l.para > l.de);
    const txt = textoWhatsapp({ S, top: notas.top, diagnostico: diag });
    assert.ok(!txt.includes('—'));
    assert.doesNotMatch(txt, /FAMILY\b/);
    assert.equal(camposDoPerfil(S).nome, S.profile.nomeCompleto);
  });
}

test('E-2 com passaporte saindo: alerta do passaporte no diagnóstico', async () => {
  const { S, final } = await fimDe(ROTEIROS.find(r => r.id === 'e2-com-tratado-curto'));
  assert.equal(final.notaPassaporte, true);
  const notas = notasDoPerfil(S, final);
  assert.ok(diagnosticoDoPerfil(S, { final, ...notas }).alertas.some(a => /passaporte/.test(a)));
});
