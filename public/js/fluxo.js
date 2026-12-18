// Motor da conversa: o fluxo ramificado do VisaMatch (objeto `flows` de
// visamatch/frontend/index.html @ 292dbd2), sem DOM. Quem fala e pergunta é o `io`
// injetado: no navegador, o chat (app.js); nos testes, um roteiro de respostas.
//
// Regras da cópia:
// - Mesmas chaves de S.profile e mesmos valores gravados (texto exato das opções). O
//   mapeamento do HubSpot lê essas chaves e compara esses textos.
// - Mesmo roteamento, inclusive os três comportamentos suspeitos do VisaMatch, mantidos
//   de propósito para a paridade (marcados com "PARIDADE").
// - Falas reescritas na voz do Lucas. Fatos e alertas mantidos.
// - Ordem do começo diferente: o nome abre a conversa; e-mail e WhatsApp ficam para o
//   card de lead, no fim. Etapas de conta, e-mail, telefone e aviso legal não existem.
// - Cada etapa devolve o id da próxima (em vez de chamar go()). `{ silencioso: id }`
//   é o goSilent do VisaMatch: segue sem gravar histórico.
import { calcScore } from './scoring.js';
import { escapeHtml, tratamento } from './text.js';
import { CONFIG } from './config.js';
import {
  PAISES_TRATADO_TXT, GRAU_FORMACAO_OPCOES, AREA_FORMACAO_OPCOES, EMP_CONTA_PROPRIA,
  OPCOES_FUNDOS, OPCOES_POSICAO, OPCOES_FUNCIONARIOS, OPCOES_FATURAMENTO, OPCOES_INVESTIMENTO,
  OPCOES_CRITERIO, OPCOES_SIM_NAO, HABILIDADES_NIW, PROFISSOES,
  fml, stripEmoji, grauFormacaoDe, semFormacaoSuperior, parseMesAno, diffMeses, somarExpMeses,
  idadeDe, opcoesPrazoMudanca,
} from './fluxo-dados.js';
import { filtrarCandidatos, montarResultado } from './diagnostico.js';

// Flags de controle do fluxo. Ficam em S (fora de S.profile, que vai para o CRM) e
// entram no snapshot de cada etapa, para o lápis voltar sem levar flag da trilha antiga.
export const FLAGS_DE_FLUXO = ['_afterE2', '_afterEb1', '_afterFundosGC', '_afterL1', '_afterO1',
  '_afterTipoNegocio', '_afterUmAnoL1', '_completo', '_diagDone', '_empCorrigir', '_progAntesL1', '_recusouExpansao',
  '_semPerfil', '_skipEB1A', '_vistoAntesL1', '_workJaMapeado'];

export const ETAPA_INICIAL = 'contact_name';

// Resposta de quem tocou no botão de atalho de um campo de texto.
export const ATALHO = Object.freeze({ atalho: true });

const CRITERIOS = ['premios', 'assoc', 'midia', 'avaliador', 'contrib', 'lideranca', 'salario', 'artes', 'exposicoes', 'artigos'];
const CRITERIOS_EB1 = CRITERIOS.map(k => 'eb1_' + k);

export function novoEstado() {
  const S = { step: null, sStep: 0, prog: 0, nome: '', profile: {}, visto: null, vistoFiltrado: null, vistos: [], history: [] };
  for (const f of FLAGS_DE_FLUXO) S[f] = undefined;
  return S;
}

const ehCancelamento = e => e && (e.name === 'Cancelled' || e.name === 'Cancelado');
class Cancelado extends Error { constructor() { super('cancelado'); this.name = 'Cancelado'; } }

// io: {
//   dizer(html), fato(icone, html), alerta(html), pensar(ms), pausa(ms)    (podem ser async)
//   perguntar({ tipo, opcoes, modo, exemplo, atalho, atual, etapa, idx }) → Promise<valor>
//     tipo: 'opcoes' | 'texto' | 'textoAtalho' | 'mesAno' | 'dataNasc' | 'multipla'
//   resposta(rotulo, idx)      eco da resposta (balão da pessoa com lápis para o idx)
//   marcar(idx, etapa)         início de etapa com histórico (âncora do lápis)
//   progresso(pct)             barra (0 a 100)
//   fim(S)                     resultado pronto (S já filtrado como no VisaMatch)
//   erro(e)                    exceção inesperada
// }
export function criarFluxo({ io, agora = () => new Date(), utms = () => ({}) } = {}) {
  const S = novoEstado();
  let epoca = 0;

  const esc = escapeHtml;
  const nome = () => esc(S.nome);
  const dizer = h => io.dizer(h);
  const fato = (i, h) => io.fato(i, h);
  const alerta = h => io.alerta(h);
  const pensar = ms => io.pensar?.(ms);
  const pausa = ms => io.pausa?.(ms);
  const setSideStep = n => { S.sStep = n; };
  const setSideVisto = v => { if (v) S.visto = v; };
  // Barra: só sobe, exceto quando forçada (volta do lápis e saída do bloco do L-1).
  const setProgress = (pct, forcar) => {
    S.prog = forcar ? pct : Math.max(S.prog || 0, pct);
    io.progresso?.(S.prog, Boolean(forcar));
  };
  const mergeVistos = (...v) => { S.vistos = [...new Set([...(S.vistos || []), ...v])]; };

  // ── Perguntas ──────────────────────────────────────────────────
  async function perguntar(p, eco = v => String(v)) {
    const minha = epoca;
    const idx = S.history.length - 1;
    const valor = await io.perguntar({ ...p, etapa: S.step, idx });
    if (minha !== epoca) throw new Cancelado();
    io.resposta(eco(valor), idx);
    return valor;
  }
  const opcoes = lista => perguntar({ tipo: 'opcoes', opcoes: lista });
  const texto = (modo = 'texto', exemplo) => perguntar({ tipo: 'texto', modo, exemplo });
  // Campo de texto com um botão ao lado. Devolve o texto digitado, ou ATALHO se a
  // pessoa tocou no botão (o eco é o rótulo do botão).
  const textoAtalho = (modo, exemplo, atalho) =>
    perguntar({ tipo: 'textoAtalho', modo, exemplo, atalho }, v => (v === ATALHO ? atalho : String(v)));
  const mesAno = (atual = false) => perguntar({ tipo: 'mesAno', atual }, v => (v === 'atual' ? 'Atual' : v));
  const widgetMesAno = async (chave, proxima, atual = false) => { S.profile[chave] = await mesAno(atual); return proxima; };

  // ── Helpers de roteamento (flows._* do VisaMatch) ─────────────
  const F = {
    _campanhaNiw() {
      const c = (utms() || {}).utm_campaign;
      return typeof c === 'string' && /eb2niw/i.test(c);
    },
    _rotaPosGrauFormacao(val) {
      if (F._campanhaNiw()) return 'path_prof_experiencia';
      if (/ensino m[eé]dio|sem forma[cç][aã]o/i.test(val)) return F._semRedirecionarWork('path_sem_formacao');
      if (val.includes('menos de 5 anos')) return F._semRedirecionarWork('path_redireciona_work_visa');
      return 'path_prof_experiencia';
    },
    _rotaPosExperiencia(val) {
      if (F._campanhaNiw()) return 'path_prazo_gc';
      if (val.includes('recém-formado') || val.includes('3 e 5')) return F._semRedirecionarWork('path_redireciona_work_visa');
      return 'path_prazo_gc';
    },
    _rotaPosPrazo(val) {
      if (F._campanhaNiw()) return 'path_fundos_gc';
      if (val.includes('menos de 2 anos')) return F._semRedirecionarWork('path_redireciona_temporario');
      return 'path_fundos_gc';
    },
    _destinoPosFundos() {
      const destino = S._afterFundosGC || 'path_cidadania';
      S._afterFundosGC = null;
      return destino;
    },
    _perguntarUmAnoL1(destino) {
      if (S.profile.l1UmAno) return destino;
      S._afterUmAnoL1 = destino;
      return 'path_l1_um_ano';
    },
    _incluirSeCompativel(visto) {
      if (calcScore(visto, S.profile) < 0) return false;
      mergeVistos(visto);
      return true;
    },
    _copiarO1ParaEb1() {
      for (const k of CRITERIOS) {
        if (S.profile['o1_' + k] !== undefined && S.profile['eb1_' + k] === undefined) {
          S.profile['eb1_' + k] = S.profile['o1_' + k];
        }
      }
    },
    _eb1JaRespondido() {
      return CRITERIOS.every(k => S.profile['eb1_' + k] !== undefined);
    },
    _recusarExpansao() { S._recusouExpansao = true; },
    _recusouExpansao() { return S._recusouExpansao === true; },
    _semRedirecionarWork(destinoNormal) {
      return S._workJaMapeado ? 'gate_gc_nao_elegivel' : destinoNormal;
    },
    // Green Card vindo de uma trilha de trabalho: trilha completa.
    _entrarGcCompleto() {
      F._copiarO1ParaEb1();
      S._workJaMapeado = true;
      S._skipEB1A = false;
      S._afterEb1 = 'gate_work_gc_fim';
      return 'path_prof_formacao';
    },
    _exigirTipoNegocio(destino) {
      if (S.profile.tipoNegocio) return destino;
      S._afterTipoNegocio = destino;
      return 'path_e2_negocio';
    },
    _retomarPosNegocio() {
      const proximo = S._afterTipoNegocio || 'e2_gate_complementar';
      S._afterTipoNegocio = null;
      return proximo;
    },
    _rotaPosCidadania(tratado) {
      const temFormacao = !semFormacaoSuperior(S.profile);
      if (temFormacao) { setSideVisto('EB-2 NIW'); return F._rotaPosGrauFormacao(grauFormacaoDe(S.profile)); }
      if (tratado === 'Sim') { setSideVisto('E-2'); return 'path_e2_investimento'; }
      return 'path_offramp_sem_perfil';
    },
    _exigirBlocoL1(destino) {
      if (S.profile.posicao && S.profile.numFunc && S.profile.faturamento) return F._perguntarUmAnoL1(destino);
      S._afterL1 = destino;
      S._vistoAntesL1 = S.visto;
      S._progAntesL1 = S.prog;
      return 'path_l1_intro';
    },
    _fecharBlocoL1() {
      if (S._vistoAntesL1) { S.visto = S._vistoAntesL1; S._vistoAntesL1 = null; }
      if (S._progAntesL1) { setProgress(S._progAntesL1, true); S._progAntesL1 = null; }
    },
    _rotaPosGateE2(tratado) {
      const elegivel = tratado === 'Sim' || tratado === 'Sim, possuo';
      if (!elegivel) return 'gate_o1_calc';
      S._afterE2 = 'gate_e2_commit';
      return 'path_e2_investimento';
    },
  };

  // Pergunta de critério (Sim / Não / posso obter) que grava um campo e segue.
  const criterio = (pergunta, campo, proxima, ms = 400) => async () => {
    await pensar(ms);
    await dizer(pergunta);
    S.profile[campo] = await opcoes(OPCOES_CRITERIO);
    return typeof proxima === 'function' ? proxima() : proxima;
  };
  // Remuneração: a terceira opção aparece como "Não sei", mas grava o mesmo valor do VisaMatch
  // ("Não possuo, mas posso obter"), então a nota e o HubSpot não mudam.
  const OPCOES_SALARIO = ['Sim', 'Não', 'Não sei'];
  const criterioSalario = (pergunta, campo, proxima, ms = 400) => async () => {
    await pensar(ms);
    await dizer(pergunta);
    const val = await opcoes(OPCOES_SALARIO);
    S.profile[campo] = val === 'Não sei' ? OPCOES_CRITERIO[2] : val;
    return proxima;
  };
  const simNao = (pergunta, campo, proxima, ms = 400) => async () => {
    await pensar(ms);
    await dizer(pergunta);
    S.profile[campo] = await opcoes(OPCOES_SIM_NAO);
    return proxima;
  };
  const textoLivre = (pergunta, campo, proxima, modo, exemplo, ms = 350) => async () => {
    await pensar(ms);
    await dizer(typeof pergunta === 'function' ? pergunta() : pergunta);
    S.profile[campo] = await texto(modo, exemplo);
    return proxima;
  };
  const dataEm = (pergunta, chave, proxima, atual = false, ms = 350) => async () => {
    await pensar(ms);
    await dizer(pergunta);
    return widgetMesAno(chave, proxima, atual);
  };

  // ── Etapas ─────────────────────────────────────────────────────
  const etapas = {
    // Abertura do VisaFit: o nome completo é a primeira pergunta.
    async contact_name() {
      setSideStep(0); setProgress(5);
      await pensar(500);
      await dizer('Pra começar, qual é o seu <strong>nome completo</strong>? Nome e sobrenome, por favor.');
      for (;;) {
        const val = await texto('nome', 'Maria Silva');
        const limpo = val.trim().replace(/\s{2,}/g, ' ');
        const partes = limpo.split(' ').filter(p => p.length >= 2);
        if (partes.length >= 2) {
          S.nome = fml(limpo);
          S.profile.nomeCompleto = limpo;
          return 'path_select';
        }
        await dizer('Preciso do <strong>nome e do sobrenome</strong>, tá? Me manda os dois.');
      }
    },

    // ──────── TRIAGEM ────────
    async path_select() {
      setSideStep(1); setProgress(12);
      await pensar(700);
      await dizer(`Prazer, ${esc(tratamento(S.nome, CONFIG.guide.name))}! Me conta: por qual caminho você acha que pode chegar ao visto americano?`);
      await pausa(200);
      const val = await opcoes([
        'Através do meu perfil profissional',
        'Através de familiares que são cidadãos americanos ou têm Green Card',
        'Através de investimento nos EUA',
        'Não tenho certeza',
      ]);
      S.profile.caminhoPrincipal = val;
      if (val.includes('perfil profissional')) return 'path_perfil_profissional';
      if (val.includes('familiares')) return 'path_family';
      if (val.includes('investimento')) return 'path_e2_cidadania';
      return 'path_diagnostico';
    },

    async path_perfil_profissional() {
      setSideStep(1); setProgress(14);
      await pensar(600);
      await dizer('Boa! E como você imagina esse caminho?');
      await pausa(200);
      const val = await opcoes([
        'Através da minha profissão e/ou formação acadêmica',
        'Através de alguma empresa nos EUA (founder, sócio, empregador ou parceiro comercial) disposta a apoiar a aplicação do visto',
        'Através da abertura de uma empresa nos EUA',
      ]);
      S.profile.perfilProfissional = val;
      if (val.includes('profissão')) return 'path_prof_formacao';
      if (val.includes('abertura')) { S.profile.l1Contexto = 'expansao'; return 'path_work'; }
      return 'path_work';
    },

    async path_prof_formacao() {
      setProgress(16);
      if (S.profile.grauFormacao) return F._rotaPosGrauFormacao(S.profile.grauFormacao);
      await pensar(700);
      await dizer('Qual é a sua <strong>formação mais alta</strong> já concluída?');
      const val = await opcoes(GRAU_FORMACAO_OPCOES);
      S.profile.grauFormacao = val;
      return F._rotaPosGrauFormacao(val);
    },

    async path_sem_formacao() {
      await pensar(700);
      await fato('💡', 'Mesmo sem diploma superior, existem caminhos que se apoiam em <b>realizações de destaque</b> na sua área.');
      await dizer('Você tem <strong>conquistas ou reconhecimento acima da média</strong> na sua área? Prêmios nacionais ou internacionais, publicações, projetos de grande impacto, esse tipo de coisa.');
      const val = await opcoes(['Sim, tenho conquistas relevantes na sua carreira', 'Não tenho conquistas relevantes']);
      S.profile.respConquistasSemFormacao = val;
      if (val.includes('Sim')) { setSideVisto('O-1'); return 'path_work_o1'; }
      return 'path_offramp_sem_perfil';
    },

    async path_prof_experiencia() {
      if (S.profile.tempoExp) return F._rotaPosExperiencia(S.profile.tempoExp);
      setProgress(20);
      await pensar(600);
      await dizer('Há quanto tempo você trabalha na sua <strong>área de formação</strong>?');
      const val = await opcoes(['Menos de 3 anos (recém-formado)', 'Entre 3 e 5 anos', 'Entre 5 e 10 anos', 'Mais de 10 anos']);
      S.profile.tempoExp = val;
      return F._rotaPosExperiencia(val);
    },

    async path_prazo_gc() {
      if (S.profile.prazoGC && !S._workJaMapeado) return F._rotaPosPrazo(S.profile.prazoGC);
      setProgress(27);
      await pensar(700);
      await fato('⏱', 'Um processo de <b>Green Card</b> leva <b>pelo menos 2 anos</b> para sair. Dependendo da categoria e do país de nascimento, pode levar mais.');
      await pausa(300);
      await dizer('Quanto tempo você estaria disposto a <strong>esperar pela residência permanente</strong>?');
      const val = await opcoes([
        'Estou disposto a aguardar o tempo necessário',
        'Mais de 2 anos, mas quero planejar',
        'Preciso estar nos EUA em menos de 2 anos',
      ]);
      S.profile.prazoGC = val;
      return F._rotaPosPrazo(val);
    },

    async path_redireciona_temporario() {
      await pensar(600);
      await dizer(`Entendi, ${nome()}. Então vamos olhar os <strong>vistos de trabalho temporário</strong>: eles deixam você trabalhar nos EUA enquanto um Green Card pode correr em paralelo. Qual destas situações tem mais a ver com você?`);
      const val = await opcoes([
        'Possuo conquistas e reconhecimento acima da média na minha área',
        'Trabalho em empresa com filial ou operação nos EUA',
        'Sou profissional graduado buscando emprego ou oferta nos EUA',
      ]);
      S.profile.respOpcaoTemporario = val;
      if (val.includes('conquistas')) { setSideVisto('O-1'); return 'path_work_o1'; }
      if (val.includes('empresa')) return 'path_l1_intro';
      return 'path_h1b_resultado';
    },

    // Custo do processo. Exceção deliberada do VisaMatch: aqui o visto é citado.
    async path_fundos_gc() {
      if (S.profile.fundos) return F._destinoPosFundos();
      setProgress(30);
      await pensar(700);
      setSideVisto('EB-2 NIW');
      await dizer(`Valeu, ${nome()}. Com o que você me contou, já sei por onde seguir.`);
      await pausa(300);
      await dizer('Você está <strong>preparado financeiramente</strong> para o processo? O investimento total para o <strong>EB-2 NIW</strong> ou o <strong>EB-1A</strong> (honorários e documentação) fica em torno de <strong>R$ 85.000</strong>.');
      S.profile.fundos = await opcoes(OPCOES_FUNDOS);
      return F._destinoPosFundos();
    },

    async path_cidadania() {
      setProgress(33);
      if (S.profile.tratado) return 'personal_info';
      await pensar(600);
      await dizer(`Você tem cidadania, primária ou secundária, de algum <strong>país com tratado comercial com os EUA</strong>? (${PAISES_TRATADO_TXT})`);
      S.profile.tratado = await opcoes(OPCOES_SIM_NAO);
      return 'personal_info';
    },

    // ──────── FAMILY BASED ────────
    async path_family() {
      setSideVisto('Family Based'); setProgress(16);
      await pensar(700);
      await dizer('Qual é o seu <strong>vínculo com a pessoa que está nos EUA</strong>?');
      const val = await opcoes([
        'Casamento com cidadão(ã) americano(a)',
        'Filho(a) maior de 21 anos que é cidadão(ã) americano(a)',
        'Meu pai ou mãe é cidadão(ã) americano(a) e sou menor de 21 anos solteiro(a)',
        'Cônjuge ou filho menor de 21 anos de Residente Permanente (F2A)',
        'Nenhum desses casos',
      ]);
      S.profile.familyTipo = val;
      if (val === 'Nenhum desses casos') return 'path_select';
      if (val.includes('F2A')) return 'path_family_aviso';
      return 'path_family_fundos';
    },

    async path_family_aviso() {
      await pensar(500);
      await alerta('⚠️ <b>Atenção:</b> nessa categoria a espera pode passar de <b>15 anos</b> em alguns casos. Vale ter esse prazo em mente antes de seguir.');
      await dizer('Sabendo disso, quer seguir com essa avaliação?');
      const val = await opcoes(['Sim, estou ciente e quero continuar', 'Prefiro conhecer outras possibilidades']);
      S.profile.familyAviso = val;
      if (val.includes('outras')) return 'path_select';
      return 'path_family_fundos';
    },

    // Custo do processo. Exceção deliberada do VisaMatch: aqui o visto é citado.
    async path_family_fundos() {
      setProgress(25);
      await pensar(600);
      await dizer('Você está <strong>preparado financeiramente</strong> para o processo de <strong>Family Based</strong>? O investimento total (honorários e documentação) fica em torno de <strong>R$ 35.000</strong>.');
      S.profile.fundos = await opcoes(OPCOES_FUNDOS);
      return 'path_family_beneficiario';
    },

    path_family_beneficiario: textoLivre('Qual é o <strong>nome completo de quem vai receber o visto</strong> (o beneficiário)?', 'nomeBeneficiario', 'path_family_aplicante', 'nome', undefined, 500),
    path_family_aplicante: textoLivre('E o <strong>nome completo de quem vai patrocinar</strong>? É o cidadão americano ou residente permanente (o aplicante principal).', 'nomeAplicante', 'path_family_status_ap', 'nome', undefined, 500),

    async path_family_status_ap() {
      await pensar(500);
      await dizer('Qual é o <strong>status de quem vai patrocinar</strong>?');
      S.profile.statusAplicante = await opcoes(['Cidadão dos EUA', 'Green Card Holder (Residente Permanente)']);
      return 'path_family_status_ben';
    },

    async path_family_status_ben() {
      await pensar(500);
      await dizer('E qual é o <strong>status imigratório atual de quem vai receber o visto</strong>?');
      S.profile.statusBeneficiario = await opcoes(['Não está presente nos EUA', 'Visto não-imigratório (turismo, estudante etc.)', 'Sem status definido']);
      return 'gate_family_para_work';
    },

    async gate_family_para_work() {
      mergeVistos('Family Based');
      if (F._recusouExpansao()) return 'resultado';
      await pensar(600);
      await dizer('Antes de fechar: o seu perfil profissional pode abrir portas que não dependem da família. Vale olhar os dois lados. Quer que eu inclua isso na análise?');
      const val = await opcoes(['Sim, quero uma avaliação completa', 'Não, quero finalizar a avaliação por aqui']);
      S.profile.respAmpliarTrabalhoFamily = val;
      if (val.includes('Sim')) { S._afterO1 = 'gate_family_o1_fim'; return 'sc_o1_1'; }
      F._recusarExpansao();
      return 'resultado';
    },

    async gate_family_o1_fim() {
      S.vistos = [...new Set(['Family Based', ...(S.vistos || [])])];
      F._incluirSeCompativel('O-1');
      return 'resultado';
    },

    // ──────── VISTOS DE TRABALHO ────────
    async path_work() {
      setProgress(16);
      await pensar(700);
      await dizer(`${nome()}, nos vistos de trabalho tem caminhos bem diferentes entre si. Qual destas opções <strong>descreve melhor a sua situação</strong>?`);
      const val = await opcoes([
        'Trabalho em uma empresa e serei transferido para a filial nos EUA',
        'Tenho uma empresa no Brasil e quero expandir para os EUA',
        'Possuo realizações relevantes e reconhecidas na minha área',
      ]);
      if (val.includes('transferido')) { S.profile.l1Contexto = 'transferencia'; return 'path_l1_intro'; }
      if (val.includes('expandir')) { S.profile.l1Contexto = 'expansao'; return 'path_l1_intro'; }
      return 'path_work_o1';
    },

    async path_l1_intro() {
      setSideVisto('L-1'); setProgress(20);
      await pensar(700);
      await fato('🏢', 'Existe um caminho para <b>executivos, gerentes e especialistas transferidos entre filiais da mesma empresa</b>. A própria empresa (ou a filial nos EUA) é quem patrocina, e não tem sorteio.');
      await pausa(300);
      await dizer('Qual é a sua <strong>posição na empresa</strong>?');
      S.profile.posicao = await opcoes(OPCOES_POSICAO);
      return F._perguntarUmAnoL1('path_l1_empresa');
    },

    async path_l1_um_ano() {
      await pensar(500);
      await dizer('Nos últimos 3 anos, você trabalhou <strong>pelo menos 1 ano, sem interrupção, nessa empresa fora dos EUA</strong>?');
      S.profile.l1UmAno = await opcoes(OPCOES_SIM_NAO);
      const destino = S._afterUmAnoL1 || 'path_l1_empresa';
      S._afterUmAnoL1 = null;
      return destino;
    },

    path_l1_empresa: textoLivre('Qual é o <strong>nome da empresa</strong>?', 'nomeEmpresa', 'path_l1_funcionarios', 'nome', 'Rumo Tecnologia', 500),

    async path_l1_funcionarios() {
      await pensar(500);
      await dizer(`Quantos <strong>funcionários</strong> a ${esc(S.profile.nomeEmpresa || 'empresa')} tem?`);
      S.profile.numFunc = await opcoes(OPCOES_FUNCIONARIOS);
      return 'path_l1_faturamento';
    },

    async path_l1_faturamento() {
      await pensar(500);
      await dizer('E o <strong>faturamento anual</strong> da empresa, em qual faixa fica?');
      S.profile.faturamento = await opcoes(OPCOES_FATURAMENTO);
      const destino = S._afterL1 || 'l1_gate_complementar';
      S._afterL1 = null;
      return destino;
    },

    async path_work_o1() {
      setSideVisto('O-1'); setProgress(20);
      await pensar(700);
      await fato('🌟', 'Existe um caminho para quem tem <b>realizações relevantes e reconhecidas</b> em ciências, artes, educação, negócios ou esportes. Ele pede provas concretas de reconhecimento acima da média.');
      await pausa(300);
      return 'sc_o1_1';
    },

    async path_h1b_resultado() {
      mergeVistos('H-1B');
      setSideVisto('H-1B');
      if (F._recusouExpansao()) return 'resultado';
      await pensar(600);
      await dizer('Pra quem busca emprego nos EUA, o caminho mais direto é o visto de trabalho com <strong>patrocínio de uma empresa americana</strong>, e ele já entra no seu resultado. Quer que eu avalie também um caminho de <strong>Green Card sem patrocinador</strong>? Esse leva 2 anos ou mais.');
      const val = await opcoes(['Sim, quero avaliar também', 'Não, quero ver o resultado']);
      if (val.startsWith('Sim')) return 'path_offramp_hib_info';
      F._recusarExpansao();
      return 'resultado';
    },

    async path_offramp_hib_info() {
      await pensar(700);
      await fato('ℹ️', 'Os caminhos que dependem de <b>patrocínio de empresa americana</b> passam por um sorteio anual em abril. Pra quem não tem oferta de emprego, a gente olha rotas <b>que não dependem de empregador</b>.');
      await dizer(`${nome()}, existe um caminho que <strong>não exige oferta de emprego</strong> e pode combinar com o seu perfil. Quer avaliar?`);
      await opcoes(['Sim, quero avaliar esse caminho']);
      setSideVisto('EB-2 NIW');
      return 'path_fundos_gc';
    },

    // ──────── INVESTIMENTO ────────
    async path_e2_cidadania() {
      setProgress(16);
      await pensar(700);
      await fato('🤝', 'Pra quem investe num negócio nos EUA e tem cidadania de <b>país com tratado comercial</b>, existe uma rota que permite tocar o próprio negócio por lá. Ela é renovável e pode incluir cônjuge e filhos.');
      await pensar(400);
      if (S.profile.tratado) {
        if (S.profile.tratado === 'Sim') { setSideVisto('E-2'); return 'path_e2_passaporte'; }
        return 'path_e2_sem_cidadania';
      }
      await dizer(`Nesse caminho, é preciso ter cidadania de um país com tratado com os EUA, como <strong>${PAISES_TRATADO_TXT}</strong>. Você tem alguma dessas?`);
      const val = await opcoes(['Sim, possuo', 'Não possuo']);
      S.profile.tratado = val === 'Sim, possuo' ? 'Sim' : 'Não';
      if (val === 'Não possuo') return 'path_e2_sem_cidadania';
      setSideVisto('E-2');
      return 'path_e2_passaporte';
    },

    async path_e2_passaporte() {
      await pensar(500);
      await dizer('E o <strong>passaporte desse país</strong>, já está na sua mão?');
      S.profile.passaporteElegivel = await opcoes(['Sim, já tenho o passaporte', 'Ainda não, está em processo']);
      return 'path_e2_investimento';
    },

    // VisaMatch cita o visto aqui (não é exceção deliberada): a fala não nomeia.
    async path_e2_sem_cidadania() {
      await pensar(600);
      await dizer('Sem cidadania de um país com tratado, esse caminho de investidor não se aplica ao seu perfil agora. Mas tem outras portas pro seu objetivo: vou ver se você se encaixa em algum <strong>visto de trabalho</strong>.');
      await pausa(600);
      S._workJaMapeado = true;
      return 'path_e2_l1_check';
    },

    async path_e2_l1_check() {
      await pensar(500);
      await dizer('Um dos vistos de trabalho depende de uma empresa com <strong>operação nos EUA</strong>, que já exista ou que vá ser aberta. Qual destas situações é a sua?');
      const val = await opcoes([
        'Sou sócio ou trabalho em empresa que já tem operação nos EUA',
        'Tenho empresa no Brasil e quero abrir operação nos EUA',
        'Nenhuma dessas',
      ]);
      if (val.startsWith('Nenhuma')) return 'path_e2_o1';
      S.profile.l1Contexto = val.includes('já tem') ? 'transferencia' : 'expansao';
      const destino = F._exigirBlocoL1('path_e2_l1_fim');
      S._vistoAntesL1 = null;
      S._progAntesL1 = null;
      return destino;
    },

    async path_e2_l1_fim() {
      F._incluirSeCompativel('L-1');
      F._fecharBlocoL1();
      return 'path_e2_o1';
    },

    async path_e2_o1() {
      await pensar(500);
      await dizer('Agora umas perguntas rápidas sobre as suas <strong>realizações profissionais</strong>.');
      await pausa(300);
      S._afterO1 = 'gate_e2_gc';
      return 'sc_o1_1';
    },

    async gate_e2_gc() {
      F._incluirSeCompativel('O-1');
      if (F._recusouExpansao()) return 'resultado';
      await pensar(600);
      await dizer('A parte de vistos de trabalho está mapeada. Mais uma: dependendo da sua trajetória, você também pode se qualificar para um <strong>Green Card sem patrocinador</strong>. Quer incluir essa avaliação?');
      const val = await opcoes(['Sim, quero avaliação completa', 'Não, seguir com os vistos de trabalho apenas']);
      S.profile.respAmpliarGcE2 = val;
      if (val.startsWith('Não')) { F._recusarExpansao(); return 'resultado'; }
      return 'gate_e2_gc_inicio';
    },

    async gate_e2_gc_inicio() {
      S._skipEB1A = true;
      S._afterFundosGC = 'path_prof_formacao';
      return 'path_fundos_gc';
    },

    async path_e2_investimento() {
      setProgress(22);
      await pensar(600);
      await dizer('Quanto você <strong>pretende investir</strong> nos EUA, mais ou menos?');
      S.profile.investimento = await opcoes(OPCOES_INVESTIMENTO);
      const destino = S._afterE2 || 'e2_gate_complementar';
      S._afterE2 = null;
      return F._exigirTipoNegocio(destino);
    },

    // VisaMatch nomeia EB-2 NIW e EB-1A aqui (não é exceção deliberada): a fala não nomeia.
    async gate_gc_nao_elegivel() {
      await pensar(600);
      const temCriteriosEb1 = CRITERIOS_EB1.some(k => S.profile[k] !== undefined);
      const eb1Entra = temCriteriosEb1 && calcScore('EB-1A', S.profile) >= 0;
      if (eb1Entra) mergeVistos('EB-1A');
      const avaliado = ['grauFormacao' in S.profile ? 'formação' : null,
        'tempoExp' in S.profile ? 'experiência' : null,
        'prazoGC' in S.profile ? 'prazo' : null].filter(Boolean);
      const lista = avaliado.length > 1
        ? avaliado.slice(0, -1).join(', ') + ' e ' + avaliado[avaliado.length - 1]
        : (avaliado[0] || 'o seu perfil');
      await dizer(`Pelo que você me contou sobre <strong>${lista}</strong>, o Green Card que pede diploma ainda não se sustenta hoje: ele exige pós-graduação, ou graduação com experiência progressiva na área.`);
      await pausa(300);
      if (eb1Entra) {
        await dizer('Mas tem um Green Card que olha <strong>realizações</strong>, não diploma. Como você já respondeu esses critérios, ele <strong>continua na sua análise</strong>, junto com os caminhos que já mapeamos.');
      } else {
        await dizer('Isso não apaga o resto: os <strong>caminhos que já mapeamos</strong> continuam valendo, e o seu resultado vai se concentrar neles.');
      }
      await pausa(400);
      if (S.vistos && S.vistos.length && !S.vistos.includes(S.visto)) setSideVisto(S.vistos[0]);
      return 'resultado';
    },

    async path_e2_negocio() {
      await pensar(500);
      await dizer('Você já sabe que <strong>tipo de negócio</strong> quer abrir ou comprar nos EUA?');
      const val = await opcoes(['Sim, já tenho negócio definido', 'Estou pesquisando opções', 'Ainda não sei']);
      S.profile.tipoNegocio = val;
      if (val.includes('Ainda não sei')) {
        S.profile.tipoNegocioSetor = 'Ainda estou avaliando';
        return F._retomarPosNegocio();
      }
      return 'path_e2_setor';
    },

    async path_e2_setor() {
      await pensar(400);
      await dizer('E em qual <strong>setor</strong>?');
      S.profile.tipoNegocioSetor = await opcoes(['Franquia nos EUA', 'Restaurante ou alimentação', 'Serviços ou consultoria', 'Varejo ou e-commerce', 'Imóveis', 'Ainda estou avaliando']);
      return F._retomarPosNegocio();
    },

    async e2_gate_complementar() {
      setProgress(32);
      await pensar(600);
      await dizer('Antes de fechar, posso ampliar a análise para outros caminhos que o seu perfil alcança: opções de trabalho e também a <strong>residência permanente sem depender de patrocínio</strong>. Quer que eu inclua?');
      const val = await opcoes(['Sim, quero avaliação completa', 'Não, apenas este caminho']);
      S.profile.avaliacaoComplementarE2 = val;
      if (val.includes('Sim')) return 'e2_l1_posicao';
      mergeVistos('E-2');
      F._recusarExpansao();
      return 'resultado';
    },

    async e2_l1_posicao() {
      setSideVisto('L-1');
      await pensar(500);
      await dizer('Vamos falar da <strong>sua empresa</strong>. Qual é a sua posição nela?');
      S.profile.posicao = await opcoes(OPCOES_POSICAO);
      return F._perguntarUmAnoL1('e2_l1_funcionarios');
    },

    async e2_l1_funcionarios() {
      await pensar(400);
      await dizer('Quantos <strong>funcionários</strong> a empresa tem?');
      S.profile.numFunc = await opcoes(OPCOES_FUNCIONARIOS);
      return 'e2_l1_faturamento';
    },

    async e2_l1_faturamento() {
      await pensar(400);
      await dizer('E o <strong>faturamento anual</strong>?');
      S.profile.faturamento = await opcoes(OPCOES_FATURAMENTO);
      return 'e2_o1_premios';
    },

    async e2_o1_premios() {
      setSideVisto('O-1');
      await pensar(500);
      await dizer('Agora sobre <strong>reconhecimento na sua área</strong>. Você já ganhou prêmios ou reconhecimentos relevantes?');
      S.profile.o1_premios = await opcoes(OPCOES_CRITERIO);
      return 'e2_o1_midia';
    },
    e2_o1_midia: criterio('Já saiu alguma matéria em mídia relevante sobre você ou o seu trabalho?', 'o1_midia', 'e2_o1_contrib'),
    e2_o1_contrib: criterio('Você tem contribuições originais reconhecidas na sua área?', 'o1_contrib', 'e2_o1_lideranca'),
    e2_o1_lideranca: criterio('Você ocupa ou já ocupou um papel de liderança em organizações de destaque?', 'o1_lideranca', 'e2_resultado_multiplo'),

    async e2_resultado_multiplo() {
      mergeVistos('E-2');
      const extrasE2 = ['L-1', 'O-1'].filter(v => F._incluirSeCompativel(v));
      setSideVisto(['E-2', ...extrasE2].join(' + '));
      return F._entrarGcCompleto();
    },

    async l1_gate_complementar() {
      setProgress(32);
      await pensar(600);
      await dizer('Antes de fechar, posso ampliar a análise para outros caminhos que o seu perfil alcança: opções de trabalho e também a <strong>residência permanente sem depender de patrocínio</strong>. Quer que eu inclua?');
      const val = await opcoes(['Sim, quero avaliação completa', 'Não, apenas este caminho']);
      S.profile.respAmpliarL1 = val;
      if (val.includes('Sim')) {
        F._incluirSeCompativel('L-1');
        return 'l1_gate_e2';
      }
      F._incluirSeCompativel('L-1');
      F._recusarExpansao();
      return 'resultado';
    },

    async l1_gate_e2() {
      await pensar(500);
      if (S.profile.tratado) return 'l1_gate_e2_inv';
      await dizer(`Você tem cidadania de algum país com <strong>tratado comercial</strong> com os EUA? (${PAISES_TRATADO_TXT})`);
      const val = await opcoes(OPCOES_SIM_NAO);
      S.profile.tratado = val === 'Sim' ? 'Sim' : 'Não';
      return 'l1_gate_e2_inv';
    },

    async l1_gate_e2_inv() {
      await pensar(400);
      await dizer('Quanto você pretende investir nos EUA, mais ou menos?');
      S.profile.investimento = await opcoes(OPCOES_INVESTIMENTO);
      S._afterO1 = 'l1_gate_o1_fim';
      return F._exigirTipoNegocio('sc_o1_1');
    },

    async l1_gate_o1_fim() {
      F._incluirSeCompativel('L-1');
      const extrasL1 = [];
      if (S.profile.tratado === 'Sim') {
        S.vistos = [...new Set([...S.vistos, 'E-2'])];
        extrasL1.push('E-2');
      }
      if (F._incluirSeCompativel('O-1')) extrasL1.push('O-1');
      setSideVisto(['L-1', ...extrasL1].join(' + '));
      return F._entrarGcCompleto();
    },

    async path_redireciona_work_visa() {
      await pensar(700);
      await dizer('Com o tempo de formação e de experiência que você tem hoje, o Green Card ainda não é o melhor passo. Vamos olhar os vistos de trabalho temporário, que podem ser o caminho certo agora.');
      await pausa(300);
      const val = await opcoes([
        'Trabalho em uma empresa e serei transferido para a filial nos EUA',
        'Tenho uma empresa no Brasil e quero expandir para os EUA',
        'Possuo realizações relevantes e reconhecidas na minha área',
      ]);
      if (val.includes('transferido')) { S.profile.l1Contexto = 'transferencia'; return 'path_l1_intro'; }
      if (val.includes('expandir')) { S.profile.l1Contexto = 'expansao'; return 'path_l1_intro'; }
      return 'path_work_o1';
    },

    // ──────── NÃO TENHO CERTEZA ────────
    async path_diagnostico() {
      setProgress(14);
      await pensar(700);
      await dizer(`Sem problema, ${nome()}! Eu te ajudo a achar o melhor caminho. Pra começar, qual é a sua <strong>formação mais alta</strong> já concluída?`);
      S.profile.grauFormacao = await opcoes(GRAU_FORMACAO_OPCOES);
      return 'path_diag_cidadania';
    },

    async path_diag_cidadania() {
      await pensar(500);
      if (S.profile.tratado) return F._rotaPosCidadania(S.profile.tratado);
      await dizer(`Você tem cidadania, primária ou secundária, de algum <strong>país com tratado comercial com os EUA</strong>? (${PAISES_TRATADO_TXT})`);
      const val = await opcoes(OPCOES_SIM_NAO);
      S.profile.tratado = val;
      return F._rotaPosCidadania(val);
    },

    async path_offramp_sem_perfil() {
      setProgress(30);
      await pensar(700);
      await dizer('Com o perfil de hoje, os vistos de trabalho e o Green Card ainda pedem algumas bases que precisam ser construídas. A boa notícia: <strong>isso tem caminho</strong>, e eu preparei um relatório pra você começar.');
      await pausa(400);
      S._semPerfil = true;
      S.vistos = [];
      return 'resultado';
    },

    // ──────── PERFIL PESSOAL ────────
    async personal_info() {
      setSideStep(2); setProgress(36);
      await pensar(700);
      await dizer(`Ótimo, ${nome()}! Agora umas informações pessoais. Qual é a sua <strong>data de nascimento</strong>?`);
      await pausa(200);
      const val = await perguntar({ tipo: 'dataNasc' });
      S.profile.dataNasc = val;
      const idade = idadeDe(val, agora());
      if (idade !== null) S.profile.idade = idade;
      return 'pi_local';
    },

    async pi_local() {
      await pensar(400);
      await dizer('Onde você mora hoje?');
      const val = await opcoes(['Brasil 🇧🇷', 'Estados Unidos 🇺🇸', 'Outro país']);
      if (val.includes('Outro')) return 'pi_local_outro';
      S.profile.localMora = stripEmoji(val);
      return 'pi_profissao';
    },

    async pi_local_outro() {
      await pensar(300);
      await dizer('Em qual país você mora?');
      S.profile.localMora = stripEmoji(await texto('texto', 'Portugal'));
      return 'pi_profissao';
    },

    async pi_profissao() {
      await pensar(400);
      await dizer('Qual é a sua <strong>profissão</strong>?');
      const val = await opcoes(PROFISSOES);
      S.profile.profissao = val;
      if (val === 'Outra') return 'pi_profissao_outra';
      return 'pi_hist_2';
    },

    async pi_profissao_outra() {
      await pensar(300);
      await dizer('Me conta qual é a sua profissão.');
      S.profile.profissao = stripEmoji(await texto('texto', 'Engenheiro de Software'));
      return 'pi_hist_2';
    },

    pi_hist_2: simNao('Você já teve algum <strong>pedido de visto ou de residência</strong> para os EUA negado?', 'vistoNegado', 'pi_hist_3', 350),

    async pi_hist_3() {
      await pensar(350);
      await dizer('Você já esteve nos Estados Unidos?');
      S.profile.historicoPermanenciaEUA = await opcoes([
        'Sim, legalmente',
        'Sim, mas fiquei fora de status (além do tempo permitido ou trabalhando sem autorização)',
        'Sim, entrei sem inspeção (pela fronteira, sem passar pela imigração)',
        'Não, nunca estive nos EUA',
      ]);
      return 'prazo_mudanca';
    },

    async prazo_mudanca() {
      await pensar(400);
      await dizer('Quando você pretende <strong>se mudar para os EUA</strong>?');
      S.profile.prazoMudanca = await opcoes(opcoesPrazoMudanca(agora()));
      return 'pi_area_formacao';
    },

    async pi_area_formacao() {
      await pensar(400);
      await dizer('Como o seu <strong>trabalho de hoje</strong> se relaciona com a sua <strong>formação acadêmica</strong>?');
      const val = await opcoes(AREA_FORMACAO_OPCOES.map(o => o.txt));
      const op = AREA_FORMACAO_OPCOES.find(o => o.txt === val);
      S.profile.areaAtuacaoFormacaoCod = op ? op.cod : '';
      S.profile.areaAtuacaoFormacao = val;
      return 'academic_start';
    },

    // ──────── FORMAÇÃO ACADÊMICA ────────
    async academic_start() {
      setSideStep(3); setProgress(52);
      await pensar(600);
      await dizer('Agora a sua <strong>formação acadêmica</strong>. Em qual <strong>instituição de ensino superior</strong> você estudou ou estuda?');
      S.profile.instAcad1 = await texto('nome', 'USP');
      return 'ac_curso';
    },
    ac_curso: textoLivre('Qual é o <strong>curso</strong>?', 'curso1', 'ac_inicio', 'texto', 'Engenharia Civil', 400),
    ac_inicio: dataEm('Quando você <strong>começou</strong> esse curso?', 'acInicio1', 'ac_status', false, 400),

    async ac_status() {
      await pensar(400);
      await dizer('Você <strong>concluiu</strong> essa formação?');
      const val = await opcoes(['Sim, concluí', 'Ainda estou cursando', 'Não, curso incompleto']);
      S.profile.acStatus1 = val;
      if (val === 'Sim, concluí') return 'ac_conclusao';
      return 'ac_segunda';
    },
    ac_conclusao: dataEm('Quando você <strong>se formou</strong>?', 'acConclusao1', 'ac_valida_formacao'),

    // Conferência: "mais de 5 anos" contra a data de conclusão informada.
    async ac_valida_formacao() {
      const grau = S.profile.grauFormacao || '';
      const concl = S.profile.acConclusao1;
      if (grau.includes('mais de 5 anos') && concl) {
        const dConcl = parseMesAno(concl, agora());
        if (dConcl) {
          const anosAtras = diffMeses(dConcl, agora()) / 12;
          if (anosAtras < 5) {
            await pensar(500);
            await dizer(`Você marcou <strong>"Bacharelado concluído há mais de 5 anos"</strong>, mas a conclusão foi em <strong>${esc(concl)}</strong>, há menos de 5 anos. Quer confirmar ou corrigir?`);
            const val = await opcoes(['Confirmar, a data está correta', 'Corrigir a data', 'Corrigir a seleção anterior']);
            if (val === 'Confirmar, a data está correta') {
              S.profile.grauFormacao = 'Bacharelado/Licenciatura concluído há menos de 5 anos';
              return 'ac_segunda';
            }
            if (val === 'Corrigir a data') return 'ac_conclusao';
            return 'ac_corrige_formacao';
          }
        }
      }
      return { silencioso: 'ac_segunda' };
    },

    async ac_corrige_formacao() {
      await pensar(400);
      await dizer('Sem problema. Qual é a sua <strong>formação mais alta</strong> já concluída?');
      S.profile.grauFormacao = await opcoes(GRAU_FORMACAO_OPCOES);
      return 'ac_valida_formacao';
    },

    async ac_segunda() {
      await pensar(400);
      await dizer('Você estudou em <strong>outra instituição de ensino superior</strong>?');
      const val = await opcoes(OPCOES_SIM_NAO);
      return val === 'Sim' ? 'ac_inst2' : 'prof_exp_start';
    },
    ac_inst2: textoLivre('Qual foi a <strong>segunda instituição</strong>?', 'instAcad2', 'ac_curso2', 'nome', 'USP'),
    ac_curso2: textoLivre('E o <strong>segundo curso</strong>?', 'curso2', 'ac_nivel2', 'texto', 'Engenharia Civil', 300),

    async ac_nivel2() {
      await pensar(300);
      await dizer('Qual é o nível dessa segunda formação?');
      S.profile.nivelAcad2 = await opcoes(['Graduação', 'Pós-Graduação', 'Mestrado', 'Doutorado']);
      return 'ac_inicio2';
    },
    ac_inicio2: dataEm('Quando ela <strong>começou</strong>?', 'acInicio2', 'ac_status2', false, 300),

    async ac_status2() {
      await pensar(300);
      await dizer('Você <strong>concluiu</strong> essa segunda formação?');
      const val = await opcoes(['Sim, concluí', 'Ainda estou cursando', 'Não, incompleto']);
      S.profile.acStatus2 = val;
      return val === 'Sim, concluí' ? 'ac_conclusao2' : 'prof_exp_start';
    },
    ac_conclusao2: dataEm('E quando <strong>terminou</strong>?', 'acConclusao2', 'prof_exp_start', false, 300),

    // ──────── EXPERIÊNCIA PROFISSIONAL ────────
    async prof_exp_start() {
      setSideStep(4); setProgress(65);
      await pensar(600);
      await dizer('Agora a sua <strong>experiência profissional</strong>. Qual é a <strong>empresa onde você trabalha hoje</strong>, ou a última onde trabalhou? Se trabalha por conta própria, é só tocar no botão.');
      const val = await textoAtalho('nome', 'Rumo Tecnologia', EMP_CONTA_PROPRIA);
      S.profile.emp1Nome = val === ATALHO ? EMP_CONTA_PROPRIA : val;
      return 'pe_ramo1';
    },

    pe_ramo1: textoLivre(() => (S.profile.emp1Nome === EMP_CONTA_PROPRIA
      ? 'Em qual <strong>ramo</strong> você trabalha por conta própria?'
      : `Qual é o <strong>ramo de atuação</strong> da ${esc(S.profile.emp1Nome)}?`), 'emp1Ramo', 'pe_cargo1', 'texto', 'Tecnologia'),
    pe_cargo1: textoLivre('Qual é (ou foi) o seu <strong>cargo</strong> lá?', 'emp1Cargo', 'pe_entrada1', 'texto', 'Gerente de Projetos'),
    pe_entrada1: dataEm('Quando você <strong>entrou</strong> nessa empresa?', 'emp1Entrada', 'pe_saida1'),
    pe_saida1: dataEm('E quando <strong>saiu</strong>? Se ainda está lá, toque em "Atual".', 'emp1Saida', 'pe_segunda', true),

    // Conferência no fim do bloco: experiência declarada contra as datas das três empresas.
    async pe_valida1() {
      if (S.profile.expAdicionais) return 'pe_gap_check';
      const mesesCalc = somarExpMeses(S.profile, agora());
      const anosCalc = Math.round(mesesCalc / 12 * 10) / 10;
      const decl = S.profile.tempoExp || '';
      const rangeMap = {
        'Menos de 3 anos (recém-formado)': [0, 3],
        'Entre 3 e 5 anos': [3, 5],
        'Entre 5 e 10 anos': [5, 10],
        'Mais de 10 anos': [10, 99],
      };
      // PARIDADE: casa pela 1ª palavra ("Entre 5 e 10" pega a faixa de "Entre 3 e 5").
      const range = Object.entries(rangeMap).find(([k]) => decl.includes(k.split(' ')[0]) || decl === k);
      const minDecl = range ? range[1][0] : null;
      if (minDecl !== null && mesesCalc > 0 && anosCalc < minDecl - 2) {
        await pensar(500);
        await dizer(`Pelas datas que você passou, contei mais ou menos <strong>${anosCalc} anos</strong> de experiência, e antes você tinha dito <strong>"${esc(decl)}"</strong>. Quer corrigir alguma data ou tem experiências que não entraram na lista?`);
        const val = await opcoes(['Tenho outras experiências não listadas', 'Quero corrigir as datas', 'As informações estão corretas']);
        if (val === 'Tenho outras experiências não listadas') {
          await dizer('Me conta rapidinho quais são essas outras experiências:');
          S.profile.expNaoListada = await texto('texto');
          return 'pe_gap_check';
        }
        if (val === 'Quero corrigir as datas') return 'pe_corrige_qual';
        S.profile.coerenciaExperienciaConfirmada = true;
        return 'pe_gap_check';
      }
      return 'pe_gap_check';
    },

    async pe_corrige_qual() {
      const emps = [1, 2, 3].filter(i => S.profile['emp' + i + 'Nome']);
      if (emps.length === 1) { S._empCorrigir = emps[0]; return 'pe_corrige_entrada'; }
      await pensar(400);
      await dizer('Em qual empresa você quer <strong>corrigir as datas</strong>?');
      const rotulos = emps.map(i => S.profile['emp' + i + 'Nome']);
      const val = await opcoes(rotulos);
      S._empCorrigir = emps[rotulos.indexOf(val)];
      return 'pe_corrige_entrada';
    },

    async pe_corrige_entrada() {
      const i = S._empCorrigir || 1;
      await pensar(350);
      await dizer(`Quando você <strong>entrou</strong> na ${esc(S.profile['emp' + i + 'Nome'] || 'empresa')}?`);
      return widgetMesAno('emp' + i + 'Entrada', 'pe_corrige_saida');
    },

    async pe_corrige_saida() {
      const i = S._empCorrigir || 1;
      await pensar(350);
      await dizer(`E quando <strong>saiu</strong> da ${esc(S.profile['emp' + i + 'Nome'] || 'empresa')}?${i === 1 ? ' Se ainda está lá, toque em "Atual".' : ''}`);
      return widgetMesAno('emp' + i + 'Saida', 'pe_valida1', i === 1);
    },

    async pe_segunda() {
      await pensar(400);
      await dizer('Você teve <strong>experiência relevante em outra empresa</strong>?');
      const val = await opcoes(OPCOES_SIM_NAO);
      return val === 'Sim' ? 'pe_emp2' : 'pe_exp_adicionais';
    },
    pe_emp2: textoLivre('Qual é o nome da empresa <strong>anterior a essa</strong>?', 'emp2Nome', 'pe_ramo2', 'nome', 'Rumo Tecnologia'),
    pe_ramo2: textoLivre(() => `Qual é o ramo de atuação da ${esc(S.profile.emp2Nome)}?`, 'emp2Ramo', 'pe_cargo2', 'texto', 'Tecnologia', 300),
    pe_cargo2: textoLivre('Qual era o seu <strong>cargo</strong> nessa empresa?', 'emp2Cargo', 'pe_entrada2', 'texto', 'Gerente de Projetos', 300),
    pe_entrada2: dataEm('Quando você <strong>entrou</strong> nela?', 'emp2Entrada', 'pe_saida2', false, 300),
    // Sem "Atual": da segunda empresa em diante é passado.
    pe_saida2: dataEm('E quando <strong>saiu</strong>?', 'emp2Saida', 'pe_terceira', false, 300),

    async pe_terceira() {
      await pensar(350);
      await dizer('Teve uma <strong>terceira empresa</strong> relevante?');
      const val = await opcoes(OPCOES_SIM_NAO);
      return val === 'Sim' ? 'pe_emp3' : 'pe_exp_adicionais';
    },
    pe_emp3: textoLivre('Qual é o nome da <strong>terceira empresa</strong>?', 'emp3Nome', 'pe_ramo3', 'nome', 'Rumo Tecnologia', 300),
    pe_ramo3: textoLivre(() => `Qual é o ramo de atuação da ${esc(S.profile.emp3Nome)}?`, 'emp3Ramo', 'pe_cargo3', 'texto', 'Tecnologia', 300),
    pe_cargo3: textoLivre('Qual era o seu <strong>cargo</strong> nessa terceira empresa?', 'emp3Cargo', 'pe_entrada3', 'texto', 'Gerente de Projetos', 300),
    pe_entrada3: dataEm('Quando você <strong>entrou</strong> nela?', 'emp3Entrada', 'pe_saida3', false, 300),
    pe_saida3: dataEm('E quando <strong>saiu</strong>?', 'emp3Saida', 'pe_exp_adicionais', false, 300),

    async pe_exp_adicionais() {
      await pensar(350);
      await dizer('Teve <strong>outras experiências relevantes</strong>? Vale autônomo, freelancer ou empresa própria. Conta a empresa, a função e o período.');
      const atalho = 'Não tenho outras experiências';
      const val = await textoAtalho('texto', 'Consultor autônomo, gestão de projetos, 2015 a 2018', atalho);
      if (val !== ATALHO) S.profile.expAdicionais = val;
      return 'pe_valida1';
    },

    // PARIDADE (suspeita 1 do VisaMatch): compara emp1Saida com emp2Entrada e
    // emp2Saida com emp3Entrada, mas a empresa 2 é ANTERIOR à 1. Só pega lacuna com
    // datas invertidas. Mantido como está.
    async pe_gap_check() {
      const pares = [
        { saida: S.profile.emp1Saida, entrada: S.profile.emp2Entrada },
        { saida: S.profile.emp2Saida, entrada: S.profile.emp3Entrada },
      ];
      let gap = null;
      for (const { saida, entrada } of pares) {
        if (!saida || !entrada) continue;
        const dSaida = parseMesAno(saida, agora());
        const dEntrada = parseMesAno(entrada, agora());
        if (dSaida && dEntrada && dEntrada > dSaida) {
          const meses = diffMeses(dSaida, dEntrada);
          if (meses > 12) { gap = { saida, entrada, meses }; break; }
        }
      }
      if (gap) {
        await pensar(500);
        await dizer(`Vi um período sem vínculo de trabalho entre <strong>${esc(gap.saida)}</strong> e <strong>${esc(gap.entrada)}</strong>. O que rolou nesse intervalo? Escreve do seu jeito: negócio próprio, freelancer, pós-graduação, sabático, mudança de carreira, o que for.`);
        const v = await texto('texto');
        S.profile.gapExplicacao = `${gap.saida}–${gap.entrada}: ${v}`;
        return 'pe_projetos';
      }
      return 'pe_projetos';
    },

    async pe_projetos() {
      await pensar(500);
      await dizer('Você fez <strong>projetos com resultados importantes</strong> para uma empresa, para a sociedade ou para a sua área?');
      const val = await opcoes(OPCOES_SIM_NAO);
      S.profile.temProjetos = val;
      return val === 'Sim' ? 'pe_projetos_desc' : 'scoring_intro';
    },
    pe_projetos_desc: textoLivre('Me conta rapidinho que projetos foram esses e que resultados trouxeram:', 'projetosDesc', 'scoring_intro', 'texto', undefined, 400),

    // ──────── CRITÉRIOS ────────
    // PARIDADE (suspeita 3 do VisaMatch): esta fala revela o visto ({visto}) no meio
    // do questionário. Mantida de propósito.
    async scoring_intro() {
      setSideStep(5); setProgress(78);
      const semScoring = ['Family Based', 'H-1B'];
      if (semScoring.includes(S.visto)) return 'resultado';
      await pensar(700);
      await dizer(`Estamos quase lá, <strong>${nome()}</strong>! Agora vêm umas perguntas específicas sobre os critérios de pré-elegibilidade para o <strong>${esc(S.visto)}</strong>. Elas pesam direto na sua pontuação.`);
      await opcoes(['Entendido, vamos lá!']);
      if (S.visto === 'EB-2 NIW') return 'sc_niw_1';
      if (S.visto === 'EB-1A') return 'sc_eb1_1';
      if (S.visto === 'O-1') return 'sc_o1_1';
      return 'resultado';
    },

    sc_niw_1: simNao('Você tem, ou conseguiria, <strong>cartas de recomendação</strong> de pessoas de destaque na sua área?', 'niw_cartas', 'sc_niw_2', 500),
    sc_niw_2: simNao('Você tem <strong>certificados de palestras</strong> que deu, ou de participação na organização de eventos da sua área?', 'niw_palestras', 'sc_niw_3'),
    sc_niw_3: simNao('Tem comprovação de que já participou como <strong>avaliador ou especialista em bancas</strong> acadêmicas ou profissionais?', 'niw_bancas', 'sc_niw_4'),
    sc_niw_4: simNao('Tem comprovação de <strong>reportagens ou entrevistas</strong> em que você foi citado como fonte?', 'niw_reportagens', 'sc_niw_5'),
    sc_niw_5: simNao('Você já <strong>publicou artigos seus</strong> em revistas científicas ou na mídia em geral?', 'niw_artigos', 'sc_niw_6'),
    sc_niw_6: simNao('Já participou de <strong>projetos de pesquisa</strong> na sua área?', 'niw_pesquisa', 'sc_niw_7'),
    sc_niw_7: simNao('Tem comprovação de <strong>prêmios ou reconhecimentos</strong> pelo seu trabalho?', 'niw_premios', 'sc_niw_8'),
    sc_niw_8: simNao('Tem <strong>certificados de cursos ou treinamentos</strong> na sua área?', 'niw_cursos', 'sc_niw_9'),
    sc_niw_9: simNao('Tem <strong>registro em conselho profissional</strong> ou certificação de alguma organização reconhecida?', 'niw_licencas', 'sc_niw_hab'),

    async sc_niw_hab() {
      setProgress(86);
      await pensar(500);
      await dizer('Marca os critérios abaixo que você acha que <strong>atende</strong>. Pode escolher mais de um, ou nenhum.');
      const textos = HABILIDADES_NIW.map(h => h.txt);
      const marcados = await perguntar({ tipo: 'multipla', opcoes: textos },
        sel => (sel.length ? sel.join(', ') : 'Nenhum critério selecionado'));
      const sel = new Set(marcados);
      // Grava false nas não marcadas: quem viu a lista e não marcou respondeu "Não".
      HABILIDADES_NIW.forEach(h => { S.profile[h.campo] = sel.has(h.txt); });
      if (S._skipEB1A === true) {
        F._incluirSeCompativel('EB-2 NIW');
        return 'resultado';
      }
      return 'sc_eb1_intro';
    },

    async sc_eb1_intro() {
      setProgress(90);
      if (F._eb1JaRespondido()) return 'sc_eb1_decide';
      await pensar(600);
      await fato('⭐', 'Agora vou olhar <b>critérios extras</b>, os mesmos usados para avaliar profissionais que estão no topo da área.');
      await pausa(300);
      await dizer('Responde pensando nas suas realizações mais fortes:');
      return 'sc_eb1_1';
    },

    sc_eb1_1: criterio('Já saíram <strong>reportagens ou matérias sobre você</strong> em revistas, jornais ou mídias de grande alcance, nacional ou internacional?', 'eb1_midia', 'sc_eb1_2'),
    sc_eb1_2: criterio('O seu trabalho já foi <strong>exibido em exposições ou mostras importantes</strong>, no Brasil ou fora?', 'eb1_exposicoes', 'sc_eb1_3'),
    sc_eb1_3: criterio('Você já teve <strong>cargo de liderança ou papel crítico</strong> em alguma organização importante da sua área?', 'eb1_lideranca', 'sc_eb1_4'),
    sc_eb1_4: criterioSalario('A sua <strong>remuneração</strong> é comprovadamente acima da média da sua área?', 'eb1_salario', 'sc_eb1_5'),
    sc_eb1_5: criterio('Você já recebeu <strong>prêmios de excelência</strong> reconhecidos no Brasil ou lá fora?', 'eb1_premios', 'sc_eb1_6'),
    sc_eb1_6: criterio('Você faz parte de <strong>associações que só aceitam quem tem destaque</strong> (por convite ou mérito)?', 'eb1_assoc', 'sc_eb1_7'),
    sc_eb1_7: criterio('Já te convidaram para <strong>avaliar o trabalho de outras pessoas</strong>, sozinho ou num painel?', 'eb1_avaliador', 'sc_eb1_8'),
    sc_eb1_8: criterio('Tem provas de <strong>contribuições originais importantes</strong> para a sua área (científicas, artísticas ou de negócios)?', 'eb1_contrib', 'sc_eb1_9'),
    sc_eb1_9: criterio('Você já teve <strong>sucesso comercial comprovado em artes performáticas</strong> (música, cinema, teatro, dança)?', 'eb1_artes', 'sc_eb1_10'),
    sc_eb1_10: criterio('Você é <strong>autor de artigos acadêmicos publicados</strong> em revistas ou publicações profissionais reconhecidas?', 'eb1_artigos', 'sc_eb1_decide'),

    // PARIDADE (suspeita 2 do VisaMatch): conta "Sim" em só 7 dos 10 critérios
    // (fora artes, exposicoes e artigos) para escolher S.visto. Mantido.
    async sc_eb1_decide() {
      const keysEb1 = ['eb1_premios', 'eb1_assoc', 'eb1_midia', 'eb1_avaliador', 'eb1_contrib', 'eb1_lideranca', 'eb1_salario'];
      const simCount = keysEb1.filter(k => S.profile[k] === 'Sim').length;
      F._incluirSeCompativel('EB-2 NIW');
      mergeVistos('EB-1A');
      if (simCount >= 3) { setSideVisto('EB-1A'); S.visto = 'EB-1A'; } else { setSideVisto('EB-2 NIW'); S.visto = 'EB-2 NIW'; }
      return S._afterEb1 || 'gate_pos_eb1';
    },

    // ──────── GATES CRUZADOS ────────
    async gate_pos_eb1() {
      if (F._recusouExpansao()) return 'resultado';
      await pensar(600);
      await dizer('Uma verificação rápida antes do resultado: você é <strong>empresário</strong> ou tem <strong>cargo de gerência</strong> em alguma empresa no Brasil?');
      const val = await opcoes(OPCOES_SIM_NAO);
      S.profile.ehEmpresario = val;
      return val === 'Sim' ? 'gate_l1_expansao' : 'gate_e2_check';
    },

    async gate_l1_expansao() {
      await pensar(500);
      await dizer('Essa empresa já tem <strong>operação nos EUA</strong>, ou vocês planejam abrir uma?');
      const val = await opcoes(['Já temos operação nos EUA', 'Planejamos abrir uma operação nos EUA', 'Não, apenas no Brasil']);
      if (val.includes('Não')) return 'gate_e2_check';
      S.profile.l1Contexto = val.includes('Já temos') ? 'transferencia' : 'expansao';
      return F._exigirBlocoL1('gate_l1_fim');
    },

    async gate_l1_fim() {
      F._incluirSeCompativel('L-1');
      F._fecharBlocoL1();
      return 'gate_e2_check';
    },

    async gate_e2_check() {
      await pensar(400);
      await dizer('E você tem interesse em <strong>investir num negócio nos EUA</strong> como caminho para o visto?');
      const val = await opcoes(['Sim, tenho interesse', 'Não, não é o meu caso']);
      S.profile.interesseInvestir = val;
      if (!val.startsWith('Sim')) return 'gate_o1_calc';
      return 'gate_e2_cidadania';
    },

    async gate_e2_cidadania() {
      await pensar(400);
      const tratado = S.profile.tratado || S.profile.tratadoCidadania || S.profile.tratadoDiag || null;
      if (tratado) return F._rotaPosGateE2(tratado);
      await dizer(`Você tem cidadania de algum país com <strong>tratado comercial</strong> com os EUA? (${PAISES_TRATADO_TXT})`);
      const val = await opcoes(OPCOES_SIM_NAO);
      S.profile.tratado = val;
      return F._rotaPosGateE2(val);
    },

    async gate_e2_commit() {
      mergeVistos('E-2');
      return 'gate_o1_calc';
    },

    async gate_o1_calc() {
      for (const k of CRITERIOS) {
        if (S.profile['eb1_' + k] !== undefined) S.profile['o1_' + k] = S.profile['eb1_' + k];
      }
      F._incluirSeCompativel('O-1');
      return 'resultado';
    },

    sc_o1_1: criterio('Você já recebeu <strong>prêmios ou reconhecimentos nacionais ou internacionais</strong> na sua área?', 'o1_premios', 'sc_o1_2'),
    sc_o1_2: criterio('Já saiu alguma <strong>matéria em mídia relevante</strong> sobre você ou o seu trabalho?', 'o1_midia', 'sc_o1_3'),
    sc_o1_3: criterio('Você tem <strong>contribuições originais reconhecidas</strong> na sua área?', 'o1_contrib', 'sc_o1_4'),
    sc_o1_4: criterio('Você ocupa ou já ocupou um <strong>papel de liderança em organizações de destaque</strong>?', 'o1_lideranca', 'sc_o1_5'),
    sc_o1_5: criterioSalario('A sua remuneração está <strong>acima da média da sua área</strong>?', 'o1_salario', 'sc_o1_6'),
    sc_o1_6: criterio('Você faz ou já fez parte de <strong>associações que só aceitam quem tem destaque</strong> (por convite ou mérito)?', 'o1_assoc', 'sc_o1_7'),
    sc_o1_7: criterio('Já te convidaram para <strong>avaliar o trabalho de outros profissionais</strong> da sua área, sozinho ou num painel?', 'o1_avaliador', 'sc_o1_8'),
    sc_o1_8: criterio('Você já teve <strong>sucesso comercial comprovado em artes performáticas</strong> (música, cinema, teatro, dança)?', 'o1_artes', 'sc_o1_9'),
    sc_o1_9: criterio('O seu trabalho já foi exibido em <strong>exposições, mostras ou showcases reconhecidos</strong>?', 'o1_exposicoes', 'sc_o1_10'),
    sc_o1_10: criterio('Você é <strong>autor de artigos acadêmicos</strong> publicados em revistas ou publicações profissionais?', 'o1_artigos', () => S._afterO1 || 'gate_work_para_gc'),

    async gate_work_para_gc() {
      if (F._recusouExpansao()) return 'resultado';
      await pensar(600);
      await dizer('Última checagem antes do resultado: dependendo da sua trajetória, pode existir um jeito de <strong>morar nos EUA de forma permanente</strong> sem depender de patrocínio. Quer que eu veja?');
      const val = await opcoes(['Sim, quero uma avaliação completa', 'Não, quero finalizar a avaliação por aqui']);
      S.profile.respAmpliarGcTrabalho = val;
      if (!S.vistos || !S.vistos.length) {
        S.vistos = (S.visto && calcScore(S.visto, S.profile) >= 0) ? [S.visto] : [];
      }
      if (val.includes('Sim')) return F._entrarGcCompleto();
      F._recusarExpansao();
      return 'resultado';
    },

    async gate_work_gc_fim() {
      return 'resultado';
    },

    // ──────── RESULTADO ────────
    // Filtragem de candidatos igual ao VisaMatch (§1.6, passos 1 a 3). A análise e a
    // revelação ficam com quem recebe io.fim (app.js).
    // Depois da análise, o VisaMatch troca S.visto pelo visto principal (revelarVisto);
    // o S.visto filtrado fica em S.vistoFiltrado (é o que ia para o /analyze).
    async resultado() {
      setSideStep(6); setProgress(100, true);
      filtrarCandidatos(S);
      S.vistoFiltrado = S.visto;
      const final = montarResultado(S);
      if (final.principal) S.visto = final.principal;
      S._completo = true;
      await io.fim?.(S, final);
      return null;
    },
  };

  // ── Histórico e laço ───────────────────────────────────────────
  function snapFlags() {
    const f = {};
    for (const k of FLAGS_DE_FLUXO) f[k] = S[k];
    return f;
  }
  function saveHistory(step) {
    S.history.push({
      step, sStep: S.sStep, prog: S.prog, nome: S.nome,
      profileSnap: JSON.stringify(S.profile),
      visto: S.visto, vistos: [...(S.vistos || [])],
      flags: snapFlags(),
    });
    io.marcar?.(S.history.length - 1, step);
  }

  async function rodar(id) {
    const minha = ++epoca;
    let prox = id;
    let silencioso = false;
    try {
      while (prox) {
        if (!etapas[prox]) throw new Error(`etapa inexistente: ${prox}`);
        if (!silencioso) saveHistory(prox);
        S.step = prox;
        S.profile._step_atual = prox;
        const r = await etapas[prox]();
        if (minha !== epoca) return;
        if (r && typeof r === 'object') { prox = r.silencioso; silencioso = true; } else { prox = r; silencioso = false; }
      }
    } catch (e) {
      if (ehCancelamento(e) || minha !== epoca) return;
      if (io.erro) io.erro(e); else throw e;
    }
  }

  // Lápis: volta ao snapshot da etapa que fez a pergunta (rebobinaPara do VisaMatch).
  function rebobinar(idx) {
    const h = S.history[idx];
    if (!h) return false;
    S.history.length = idx;
    S.profile = JSON.parse(h.profileSnap);
    S.visto = h.visto;
    S.vistos = [...h.vistos];
    S.nome = h.nome;
    for (const k of FLAGS_DE_FLUXO) S[k] = h.flags[k];
    S.sStep = h.sStep;
    setProgress(h.prog, true);
    rodar(h.step);
    return true;
  }

  // Para a conversa sem rodar nada (ex.: antes de recomeçar).
  function parar() { epoca++; }

  return {
    S,
    etapas,
    iniciar: (id = ETAPA_INICIAL) => rodar(id),
    rebobinar,
    parar,
  };
}
