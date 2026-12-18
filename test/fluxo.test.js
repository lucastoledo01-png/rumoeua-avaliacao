// Motor da conversa (public/js/fluxo.js): comportamentos copiados do VisaMatch que os
// roteiros de paridade não isolam, lápis (volta por snapshot) e regras de texto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarFluxo, FLAGS_DE_FLUXO } from '../public/js/fluxo.js';
import { ROTEIROS } from '../tools/paridade/roteiros.js';
import { rodarRoteiro, AGORA_PADRAO } from '../tools/paridade/roteiro.js';

const agora = () => new Date(AGORA_PADRAO);

// Motor com io mudo: só para chamar uma etapa isolada.
function motorIsolado(respostas = []) {
  const perguntas = [];
  const falas = [];
  const io = {
    dizer: async h => { falas.push(h); }, fato: async (i, h) => { falas.push(h); }, alerta: async h => { falas.push(h); },
    resposta() {}, marcar() {},
    perguntar: async p => { perguntas.push(p); return respostas.shift(); },
  };
  return { fluxo: criarFluxo({ io, agora }), perguntas, falas };
}

test('PARIDADE 1: pe_gap_check compara na ordem invertida (só pega lacuna com datas trocadas)', async () => {
  // Cronologia real: empresa 2 (2005 a 2010), lacuna, empresa 1 (desde 2013). Não pergunta.
  const real = motorIsolado();
  Object.assign(real.fluxo.S.profile, { emp1Entrada: '01/2013', emp1Saida: 'atual', emp2Entrada: '01/2005', emp2Saida: '01/2010' });
  assert.equal(await real.fluxo.etapas.pe_gap_check(), 'pe_projetos');
  assert.equal(real.perguntas.length, 0);
  // Datas "invertidas": a empresa anterior começa 2 anos depois de a atual terminar. Pergunta.
  const inv = motorIsolado(['Fiz um MBA']);
  Object.assign(inv.fluxo.S.profile, { emp1Saida: '01/2015', emp2Entrada: '06/2017' });
  assert.equal(await inv.fluxo.etapas.pe_gap_check(), 'pe_projetos');
  assert.equal(inv.perguntas.length, 1);
  assert.equal(inv.fluxo.S.profile.gapExplicacao, '01/2015–06/2017: Fiz um MBA');
});

test('PARIDADE 2: sc_eb1_decide conta só 7 dos 10 critérios para escolher o visto', async () => {
  const { fluxo } = motorIsolado();
  const p = fluxo.S.profile;
  for (const k of ['premios', 'assoc', 'midia', 'avaliador', 'contrib', 'lideranca', 'salario', 'artes', 'exposicoes', 'artigos']) p['eb1_' + k] = 'Não';
  // 5 "Sim", mas só premios e midia estão entre os 7 contados.
  Object.assign(p, { eb1_premios: 'Sim', eb1_midia: 'Sim', eb1_artes: 'Sim', eb1_exposicoes: 'Sim', eb1_artigos: 'Sim' });
  assert.equal(await fluxo.etapas.sc_eb1_decide(), 'gate_pos_eb1');
  assert.equal(fluxo.S.visto, 'EB-2 NIW');
  assert.ok(fluxo.S.vistos.includes('EB-1A'));
  // Com 3 dos 7, vira EB-1A.
  p.eb1_salario = 'Sim';
  await fluxo.etapas.sc_eb1_decide();
  assert.equal(fluxo.S.visto, 'EB-1A');
});

test('PARIDADE 3: scoring_intro revela o visto no meio do questionário', async () => {
  const r = await rodarRoteiro(ROTEIROS.find(x => x.id === 'niw-profissional').respostas, { agora: AGORA_PADRAO });
  const fala = r.falas.find(f => f.etapa === 'scoring_intro');
  assert.match(fala.html, /EB-2 NIW/);
});

test('nenhum outro ponto do questionário cita o nome de um visto', async () => {
  const VISTO = /EB-2 NIW|EB-1A|\bO-1\b|\bL-1\b|\bE-2\b|H-1B|Family Based/;
  // Exceções do VisaMatch: as duas perguntas de custo (deliberadas) e scoring_intro (PARIDADE 3).
  const PERMITIDAS = new Set(['path_fundos_gc', 'path_family_fundos', 'scoring_intro']);
  for (const r of ROTEIROS) {
    const { falas } = await rodarRoteiro(r.respostas, { agora: AGORA_PADRAO, utms: r.utms || {} });
    for (const f of falas) {
      if (PERMITIDAS.has(f.etapa)) continue;
      assert.doesNotMatch(f.html, VISTO, `${r.id} / ${f.etapa}: ${f.html}`);
    }
  }
});

test('falas sem travessão e sem "Family" sozinho', async () => {
  for (const r of ROTEIROS) {
    const { falas, ecos } = await rodarRoteiro(r.respostas, { agora: AGORA_PADRAO, utms: r.utms || {} });
    for (const t of [...falas.map(f => f.html), ...ecos]) {
      assert.ok(!t.includes('—'), `travessão em: ${t}`);
      assert.doesNotMatch(t, /Family(?! Based)/, t);
    }
  }
  for (const arq of ['fluxo.js', 'fluxo-dados.js', 'diagnostico.js']) {
    assert.ok(!readFileSync(new URL(`../public/js/${arq}`, import.meta.url), 'utf8').includes('—'), `travessão em ${arq}`);
  }
});

test('o guia é o Lucas: nenhuma fala cita a Mari', async () => {
  const src = readFileSync(new URL('../public/js/fluxo.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /Mari\b/);
});

// Motor dirigido por uma fila que aceita { voltarPara: etapa }: o lápis na resposta da
// última vez que a etapa perguntou.
async function rodarComLapis(respostas) {
  const fila = [...respostas];
  let fluxo; let fim; let erro = null;
  const terminou = new Promise(r => { fim = r; });
  const balao = []; // idx de histórico de cada resposta, como o lápis do chat guarda
  const io = {
    dizer: async () => {}, fato: async () => {}, alerta: async () => {},
    marcar() {},
    resposta: (rotulo, idx) => { balao.push({ idx, etapa: fluxo.S.history[idx].step }); },
    perguntar: async p => {
      const r = fila.shift();
      if (r === undefined) throw new Error(`fila acabou em ${p.etapa}`);
      if (r && r.voltarPara) {
        const alvo = [...balao].reverse().find(b => b.etapa === r.voltarPara);
        queueMicrotask(() => fluxo.rebobinar(alvo.idx));
        return new Promise(() => {}); // a pergunta aberta morre com a volta
      }
      if (p.tipo === 'opcoes') return p.opcoes.find(o => o === r) ?? p.opcoes.filter(o => o.includes(r))[0];
      return r;
    },
    fim: async () => { fim(); }, erro: e => { erro = e; fim(); },
  };
  fluxo = criarFluxo({ io, agora });
  fluxo.iniciar();
  await terminou;
  if (erro) throw erro;
  return fluxo.S;
}

test('lápis: voltar restaura perfil, vistos e flags do snapshot e segue pela trilha nova', async () => {
  const L1 = ['Executivo / Gerente', 'Sim', 'Acme Ltda', 'Mais de 50', 'Acima de R$ 5'];
  const O1 = ['Sim', 'Sim', 'Sim', 'Sim', 'Sim', 'Não', 'Sim', 'Não', 'Não', 'Sim'];
  const comLapis = await rodarComLapis(['Gabi Torres', 'Através do meu perfil profissional', 'Através de alguma empresa',
    'Possuo realizações', ...O1, 'Sim, quero uma avaliação completa', 'Mestrado',
    { voltarPara: 'path_work' }, 'transferido', ...L1, 'Não, apenas este caminho']);
  const direto = await rodarRoteiro(ROTEIROS.find(x => x.id === 'l1-transferencia').respostas, { agora: AGORA_PADRAO });
  assert.deepEqual(comLapis.profile, direto.profile);
  assert.deepEqual(comLapis.vistos, direto.vistos);
  assert.equal(comLapis.visto, direto.visto);
  // A trilha antiga tinha ligado _workJaMapeado e _afterEb1: a volta as desfaz.
  assert.equal(comLapis._workJaMapeado, undefined);
  assert.equal(comLapis._afterEb1, undefined);
  assert.ok(FLAGS_DE_FLUXO.includes('_recusouExpansao'));
});

test('lápis: voltar para uma resposta dentro da mesma trilha troca só o que veio depois', async () => {
  const S = await rodarComLapis(['Olga Brito', 'Através de familiares', 'Casamento', 'Sim, tenho os fundos', 'João', 'Mary',
    'Cidadão dos EUA', { voltarPara: 'path_family_fundos' }, 'Talvez', 'João Souza', 'Mary Smith', 'Cidadão dos EUA',
    'Não está presente nos EUA', 'Não, quero finalizar']);
  assert.equal(S.profile.fundos, 'Talvez, preciso entender melhor');
  assert.equal(S.profile.nomeBeneficiario, 'João Souza');
  assert.deepEqual(S.vistos, ['Family Based']);
});

test('nome: pede de novo enquanto não vier nome e sobrenome', async () => {
  const S = await rodarComLapis(['Ana', 'Ana   Maria  Souza', 'Não tenho certeza', 'Ensino Médio', 'Não']);
  assert.equal(S.nome, 'Ana');
  assert.equal(S.profile.nomeCompleto, 'Ana Maria Souza');
  assert.equal(S._semPerfil, true);
});
