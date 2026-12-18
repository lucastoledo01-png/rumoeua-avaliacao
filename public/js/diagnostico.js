// Resultado do fluxo, igual ao VisaMatch (§1.6 da especificação). Sem DOM.
// O VisaFit não chama a IA (/analyze): o diagnóstico é sempre o plano B local do
// VisaMatch (buildLocalDiagnostic), que tem a mesma forma { resultados, melhor, isDual }.
import { calcScore } from './scoring.js';

// Passos 1 a 3 de `resultado` no VisaMatch, na mesma ordem. Altera S.
export function filtrarCandidatos(S) {
  const candidatos = (S.vistos && S.vistos.length) ? S.vistos : (S.visto ? [S.visto] : []);
  const compat = S._semPerfil ? [] : candidatos.filter(v => calcScore(v, S.profile) >= 0);
  S.vistos = compat;
  if (!compat.length) S._semPerfil = true;
  else if (!compat.includes(S.visto)) {
    S.visto = compat.reduce((a, b) => (calcScore(b, S.profile) > calcScore(a, S.profile) ? b : a));
  }
  return S;
}

export function scoresLocais(vistos, profile) {
  const out = {};
  for (const v of vistos || []) out[v] = calcScore(v, profile);
  return out;
}

export function classificacaoDe(score) {
  return score >= 70 ? 'Alta' : score >= 40 ? 'Moderada' : score >= 0 ? 'Em Desenvolvimento' : 'Incompatível';
}

const CHAVES_EB1 = ['premios', 'assoc', 'midia', 'avaliador', 'contrib', 'lideranca', 'salario', 'artes', 'exposicoes', 'artigos'].map(k => 'eb1_' + k);
export function parceiroLocal(visto, classificacao, p = {}) {
  if (visto === 'EB-1A') return CHAVES_EB1.filter(k => p[k] === 'Sim').length >= 3 ? 'liv' : 'phoenix';
  return (classificacao === 'Alta' || classificacao === 'Moderada') ? 'liv' : 'phoenix';
}

// buildLocalDiagnostic do VisaMatch, só com os campos que o VisaFit usa. Maior score
// primeiro (sort estável: empate fica na ordem de S.vistos).
export function diagnosticoLocal(vistos, profile) {
  const scores = [...(vistos || [])].map(v => ({ visto: v, score: calcScore(v, profile) }))
    .sort((a, b) => b.score - a.score);
  const resultados = scores.map(s => {
    const c = classificacaoDe(s.score);
    return {
      visto: s.visto,
      score: s.score,
      aprovacao_pct: Math.max(0, Math.min(100, s.score)),
      classificacao: c,
      recomendacao_parceiro: parceiroLocal(s.visto, c, profile),
    };
  });
  const melhor = resultados[0] ?? null;
  return { resultados, melhor, isDual: resultados.length > 1 };
}

// Resultado mínimo do VisaMatch, sem visto (lista vazia).
export const SEM_PERFIL = Object.freeze({
  visto: 'Perfil em Desenvolvimento', score: 0, aprovacao_pct: 0,
  classificacao: 'Em Desenvolvimento', recomendacao_parceiro: 'phoenix',
});

// vistoPrincipal do VisaMatch: o de maior score, não necessariamente S.visto.
export function vistoPrincipal(analise) {
  if (!analise) return null;
  const lista = Array.isArray(analise.resultados) ? analise.resultados : [];
  const porScore = [...lista].sort((a, b) => (b?.score ?? -Infinity) - (a?.score ?? -Infinity));
  return porScore[0] || analise.melhor || null;
}

// Tudo o que o resultado precisa, a partir de S já filtrado.
export function montarResultado(S) {
  const semPerfil = S._semPerfil === true || !(S.vistos && S.vistos.length);
  const vistos = semPerfil ? [] : [...S.vistos];
  const analise = semPerfil
    ? { resultados: [SEM_PERFIL], melhor: SEM_PERFIL, isDual: false, semPerfil: true }
    : diagnosticoLocal(vistos, S.profile);
  const principal = vistoPrincipal(analise);
  return {
    semPerfil,
    vistos,
    visto: S.visto,
    localScores: scoresLocais(vistos, S.profile),
    analise,
    principal: principal ? principal.visto : null,
    notaPassaporte: precisaNotaPassaporte(S),
  };
}

// Ressalva do passaporte (notaPassaporteE2 do VisaMatch).
export const NOTA_PASSAPORTE = '⚠️ <b>Sobre o seu passaporte:</b> o processo de <b>E-2</b> só pode começar depois que o <b>passaporte</b> do país com tratado for emitido. Como o seu ainda está saindo, considere esse prazo no seu planejamento: a avaliação vale, mas o pedido só pode ser aberto com o documento em mãos.';
export function precisaNotaPassaporte(S) {
  const resp = String((S.profile || {}).passaporteElegivel || '');
  if (!/ainda n/i.test(resp)) return false;
  const avaliados = (S.vistos && S.vistos.length) ? S.vistos : [S.visto];
  return avaliados.includes('E-2');
}
