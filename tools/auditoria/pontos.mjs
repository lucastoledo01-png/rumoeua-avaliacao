// Auditoria do "+N pontos" da conversa: roda os roteiros de paridade e, a cada resposta (mesmo
// gatilho do app: io.marcar), compara as notas antes e depois. Aponta o chip que credita pontos
// a um visto que NÃO mudou por causa da resposta (entrou na análise, saiu, trocou de candidato).
// Uso: node tools/auditoria/pontos.mjs
import { ROTEIROS } from '../paridade/roteiros.js';
import { rodarRoteiro } from '../paridade/roteiro.js';
import { notasDoPerfil } from '../../public/js/resultado.js';
import { scoreDeltas } from '../../public/js/results.js';
import { calcScore } from '../../public/js/scoring.js';

const clamp = n => Math.max(0, Math.min(100, n));
let ganhosAtual = 0, chips = 0, falsos = 0, falsosAgora = 0, quedas = 0;
const exemplos = [];
for (const [i, r] of ROTEIROS.entries()) {
  const roteiro = r.respostas ?? r.roteiro ?? r;
  let antes = null, perfilAntes = {}, etapaAntes = 'inicio';
  await rodarRoteiro(roteiro, { utms: r.utms || {},
    marcar: (S, idx, etapa) => {
      const agora = notasDoPerfil(S);
      if (antes && idx > 0) {
        const antigo = antes.visas.map(v => ({ visto: v.visto, delta: 0 }));
        // Regra antiga (sem o filtro de candidato) e a atual
        const velho = agora.visas.map(n => ({ visto: n.visto, delta: n.score - (antes.visas.find(p => p.visto === n.visto)?.score ?? 0) })).filter(d => d.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 1);
        const novo = scoreDeltas(antes.visas, agora.visas).slice(0, 1);
        for (const [regra, lista] of [['antiga', velho], ['atual', novo]]) {
          for (const d of lista) {
            // Quanto a resposta mudou a nota DESTE visto, com a mesma lista de candidatos
            const real = clamp(calcScore(d.visto, S.profile)) - clamp(calcScore(d.visto, perfilAntes));
            if (regra === 'atual') ganhosAtual++;
            const ok = real === d.delta;
            if (regra === 'antiga') { chips++; if (!ok) falsos++; }
            else if (!ok) { falsosAgora++; exemplos.push({ roteiro: i, etapa: etapaAntes, visto: d.visto, mostrado: d.delta, real }); }
            if (regra === 'antiga' && !ok && exemplos.length < 400) exemplos.push({ regra, roteiro: i, etapa: etapaAntes, visto: d.visto, mostrado: d.delta, real });
          }
        }
        for (const v of agora.visas) { const p = antes.visas.find(x => x.visto === v.visto); if (p?.applicable && v.applicable && v.score < p.score) quedas++; }
      }
      antes = agora; perfilAntes = JSON.parse(JSON.stringify(S.profile)); etapaAntes = etapa;
    },
  });
}
const porEtapa = {};
for (const e of exemplos.filter(e => e.regra === 'antiga')) porEtapa[`${e.etapa} -> ${e.visto} (+${e.mostrado}, real ${e.real})`] = (porEtapa[`${e.etapa} -> ${e.visto} (+${e.mostrado}, real ${e.real})`] || 0) + 1;
console.log(`roteiros: ${ROTEIROS.length}`);
console.log(`chips na regra antiga: ${chips}, errados: ${falsos}`);
console.log(`chips na regra atual: ${ganhosAtual}, errados: ${falsosAgora}`);
console.log(`notas que caíram entre respostas (visto em análise): ${quedas}`);
console.log('erros da regra antiga por etapa:'); for (const [k, n] of Object.entries(porEtapa).sort((a, b) => b[1] - a[1])) console.log(`  ${n}x ${k}`);
for (const e of exemplos.filter(e => !e.regra)) console.log('  ATUAL:', JSON.stringify(e));
