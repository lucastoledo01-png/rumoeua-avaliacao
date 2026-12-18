// Motor sem tela: roda public/js/fluxo.js respondendo a um roteiro, no mesmo formato do
// oráculo do VisaMatch (oraculo-visamatch.cjs). roteiro[0] é o nome completo.
// Respostas: opções pelo texto exato (ou trecho que case com uma só), texto livre,
// 'MM/AAAA' ou 'atual' nas datas, 'DD/MM/AAAA' no nascimento, lista na seleção múltipla
// e o rótulo do botão nos campos com atalho.
import { criarFluxo, ATALHO } from '../../public/js/fluxo.js';
import { montarResultado } from '../../public/js/diagnostico.js';

export const AGORA_PADRAO = Date.UTC(2026, 11, 18, 15, 0, 0);

function escolher(opcoes, resposta, etapa) {
  const exata = opcoes.find(o => o === resposta);
  if (exata !== undefined) return exata;
  const parciais = opcoes.filter(o => String(o).includes(resposta));
  if (parciais.length === 1) return parciais[0];
  throw new Error(`[${etapa}] resposta "${resposta}" não casa com uma única opção: ${JSON.stringify(opcoes)}`);
}

export async function rodarRoteiro(roteiro, { agora = AGORA_PADRAO, utms = {}, marcar } = {}) {
  const fila = [...roteiro];
  const trilha = [];
  const falas = [];
  const ecos = [];
  let fluxo;
  let fim;
  let final = null; // o que o motor entrega ao chat no fim (montarResultado)
  let erro = null;
  const terminou = new Promise(r => { fim = r; });

  const io = {
    dizer: async h => { falas.push({ etapa: fluxo.S.step, html: h }); },
    fato: async (i, h) => { falas.push({ etapa: fluxo.S.step, html: h }); },
    alerta: async h => { falas.push({ etapa: fluxo.S.step, html: h }); },
    pensar: async () => {},
    pausa: async () => {},
    resposta: (rotulo) => { ecos.push(rotulo); },
    perguntar: async (p) => {
      // contact_name não entra na trilha comparada: o oráculo começa em path_select.
      if (p.etapa !== 'contact_name') trilha.push(p.etapa);
      if (!fila.length) throw new Error(`roteiro acabou em ${p.etapa} (${p.tipo})`);
      const r = fila.shift();
      switch (p.tipo) {
        case 'opcoes': return escolher(p.opcoes, r, p.etapa);
        case 'multipla':
          if (!Array.isArray(r)) throw new Error(`[${p.etapa}] espera uma lista`);
          return p.opcoes.filter(o => r.some(x => escolher(p.opcoes, x, p.etapa) === o));
        case 'textoAtalho': return String(r).trim() === p.atalho ? ATALHO : String(r).trim();
        case 'mesAno': return r === 'Atual' ? 'atual' : r;
        default: return String(r).trim();
      }
    },
    marcar: (idx, etapa) => marcar?.(fluxo.S, idx, etapa),
    fim: async (_S, f) => { final = f; fim(); },
    erro: e => { erro = e; fim(); },
  };
  fluxo = criarFluxo({ io, agora: () => new Date(agora), utms: () => utms });
  fluxo.iniciar();
  const tempo = setTimeout(() => { erro = erro || new Error(`motor parado em ${fluxo.S.step}`); fim(); }, 5000);
  await terminou;
  clearTimeout(tempo);
  if (erro) throw erro;
  if (fila.length) throw new Error(`sobraram ${fila.length} respostas no roteiro (fim em ${fluxo.S.step}): ${JSON.stringify(fila)}`);
  const S = fluxo.S;
  const r = final ?? montarResultado(S);
  return {
    profile: JSON.parse(JSON.stringify(S.profile)),
    vistos: [...S.vistos],
    visto: S.visto,
    vistoFiltrado: S.vistoFiltrado,
    semPerfil: S._semPerfil === true,
    localScores: r.localScores,
    principal: r.principal,
    trilha,
    falas,
    ecos,
    final: r,
    fluxo,
  };
}
