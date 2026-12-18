// Oráculo de paridade: roda o fluxo REAL do VisaMatch (frontend/index.html, só leitura)
// num vm, com DOM simulado, respondendo a um roteiro. Serve para gerar os valores
// esperados dos testes de paridade (test/fixtures/paridade.json) a partir do código do
// VisaMatch, e não da nossa reimplementação.
//
// Mesmo padrão de visamatch/testes/teste-gc-trilha-completa.js: o bloco <script>
// inteiro roda no vm; só são trocadas as funções de tela que o DOM falso não aciona
// (showOpts, waitInput, waitInputComAtalho, showMonthYearWidget, a data de nascimento
// de personal_info e a seleção múltipla de sc_niw_hab). Cada troca grava os mesmos
// campos e segue para a mesma etapa que o original.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PADRAO = path.join(__dirname, '..', '..', '..', 'visamatch', 'frontend', 'index.html');

function caminhoVisaMatch() {
  return process.env.VISAMATCH_HTML || PADRAO;
}

function existeVisaMatch() {
  return fs.existsSync(caminhoVisaMatch());
}

function criaEl() {
  const el = {
    style: new Proxy({}, { get: () => '', set: () => true }),
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    dataset: {}, children: [], value: '', textContent: '', innerHTML: '',
    disabled: false, checked: false, scrollTop: 0, scrollHeight: 0, offsetHeight: 0,
    appendChild(c) { el.children.push(c); return c; },
    removeChild(c) { el.children = el.children.filter(x => x !== c); return c; },
    remove() {}, focus() {}, blur() {}, click() {}, scrollIntoView() {},
    addEventListener() {}, removeEventListener() {},
    querySelector: () => criaEl(), querySelectorAll: () => [],
    insertAdjacentHTML() {}, setAttribute() {}, getAttribute: () => null,
    removeAttribute() {}, hasAttribute: () => false, contains: () => false,
    replaceChild() {}, insertBefore(c) { el.children.push(c); return c; },
    animate: () => ({ finished: Promise.resolve(), cancel() {} }),
    select() {}, setSelectionRange() {}, scrollBy() {}, scrollTo() {},
    closest: () => null, getBoundingClientRect: () => ({ top: 0, bottom: 0, height: 0, width: 0 }),
    get lastChild() { return el.children[el.children.length - 1] || null; },
  };
  return el;
}

// Carrega o SPA uma vez por roteiro (estado limpo garantido).
function carregar(agoraMs, utms) {
  const html = fs.readFileSync(caminhoVisaMatch(), 'utf8');
  const blocos = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const script = blocos.reduce((a, b) => (b.length > a.length ? b : a), '');

  const RealDate = Date;
  class DataFixa extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(agoraMs); }
    static now() { return agoraMs; }
  }
  const doc = {
    getElementById: () => criaEl(), querySelector: () => criaEl(), querySelectorAll: () => [],
    createElement: () => criaEl(), createTextNode: () => criaEl(),
    addEventListener() {}, removeEventListener() {}, execCommand() {},
    body: criaEl(), documentElement: criaEl(), hidden: false, cookie: '',
  };
  const guardado = {};
  const armazem = {
    getItem: k => (k in guardado ? guardado[k] : null),
    setItem: (k, v) => { guardado[k] = String(v); },
    removeItem: k => { delete guardado[k]; }, clear() {},
  };
  const sandbox = {
    document: doc, console: { log() {}, warn() {}, error() {}, info() {} },
    localStorage: armazem, sessionStorage: armazem,
    location: { href: 'https://visamatch.imigrareua.com/', search: '', hash: '', pathname: '/' },
    navigator: { userAgent: 'node', language: 'pt-BR', clipboard: { writeText: async () => {} } },
    // /analyze falha de propósito: o resultado segue pelo plano B local
    // (buildLocalDiagnostic), que é o caminho que o VisaFit reproduz.
    fetch: (url) => (String(url).includes('/analyze')
      ? Promise.reject(new Error('sem IA no oráculo'))
      : Promise.resolve({ ok: true, status: 200, json: async () => ({}), text: async () => '' })),
    setTimeout: (fn) => { if (typeof fn === 'function') Promise.resolve().then(fn); return 0; },
    clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame: (fn) => { fn(0); return 0; },
    addEventListener() {}, removeEventListener() {},
    alert() {}, scrollTo() {}, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    crypto: require('crypto').webcrypto,
    URLSearchParams, URL, Date: DataFixa, Math, JSON, Promise, Intl,
    AbortController, TextEncoder, TextDecoder, Blob, FormData, Event, CustomEvent, btoa, atob,
    innerWidth: 1400,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(script + '\n;globalThis.__flows = flows; globalThis.__S = S;', sandbox, { timeout: 20000 });
  sandbox._vmUtms = { ...(utms || {}) };
  return { sandbox, flows: sandbox.__flows, S: sandbox.__S, guardado };
}

function escolher(opcoes, resposta, etapa) {
  const exata = opcoes.find(o => o === resposta);
  if (exata !== undefined) return exata;
  const parciais = opcoes.filter(o => String(o).includes(resposta));
  if (parciais.length === 1) return parciais[0];
  throw new Error(`[${etapa}] resposta "${resposta}" não casa com uma única opção: ${JSON.stringify(opcoes)}`);
}

// roteiro[0] = nome completo; o resto responde as perguntas a partir de path_select.
async function rodarVisaMatch(roteiro, { agora = Date.UTC(2026, 11, 18, 15, 0, 0), utms = {} } = {}) {
  const { sandbox, flows, S, guardado } = carregar(agora, utms);
  // O SPA abre sozinho em `welcome`: deixa essa abertura morrer em funções mudas antes
  // de instalar o motor do roteiro, e começa de um estado limpo.
  for (const f of ['showOpts', 'waitInput', 'waitInputComAtalho', 'showMonthYearWidget', 'exigirConsentimento']) sandbox[f] = () => {};
  for (let i = 0; i < 200; i++) await new Promise(r => setImmediate(r));
  Object.assign(S, { step: null, profile: {}, visto: null, vistos: [], history: [], prog: 0 });
  for (const k of vm.runInContext('FLAGS_DE_FLUXO', sandbox)) S[k] = undefined;
  const fila = [...roteiro];
  const trilha = [];
  const falas = [];
  let erro = null;
  let fim;
  const terminou = new Promise(r => { fim = r; });

  const proxima = (tipo) => {
    trilha.push(S.step);
    if (!fila.length) throw new Error(`roteiro acabou em ${S.step} (${tipo})`);
    return fila.shift();
  };
  const falhar = e => { erro = erro || e; fim(); };

  // `resultado` filtra os candidatos e logo chama think(600): é ali que se lê o S.visto
  // filtrado, antes de revelarVisto trocá-lo pelo visto principal.
  let vistoFiltrado;
  sandbox.think = async () => { if (S.step === 'resultado' && vistoFiltrado === undefined) vistoFiltrado = S.visto; };
  sandbox.pause = async () => {};
  sandbox.botMsg = async (h) => { falas.push(String(h)); };
  sandbox.showFact = async (i, h) => { falas.push(String(h)); };
  sandbox.showAlert = async (h) => { falas.push(String(h)); };
  sandbox.userMsg = () => {};
  sandbox.saveSession = () => {};
  sandbox.scrollBottom = () => {};
  sandbox.setSideDone = () => {};
  sandbox.trackConversion = () => {};

  sandbox.showOpts = (opcoes, cb) => {
    try {
      const v = escolher(opcoes, proxima('opcoes'), S.step);
      Promise.resolve().then(() => cb(v)).catch(falhar);
    } catch (e) { falhar(e); }
  };
  sandbox.waitInput = (onVal) => {
    try {
      const v = String(proxima('texto')).trim();
      Promise.resolve().then(() => onVal(v)).catch(falhar);
    } catch (e) { falhar(e); }
  };
  sandbox.waitInputComAtalho = (onVal, modo, exemplo, rotulo, onAtalho) => {
    try {
      const v = String(proxima('textoAtalho')).trim();
      Promise.resolve().then(() => (v === rotulo ? onAtalho() : onVal(v))).catch(falhar);
    } catch (e) { falhar(e); }
  };
  sandbox.showMonthYearWidget = (chave, proximaEtapa) => {
    try {
      const v = proxima('mesAno');
      S.profile[chave] = v === 'Atual' ? 'atual' : v;
      Promise.resolve().then(() => sandbox.go(proximaEtapa)).catch(falhar);
    } catch (e) { falhar(e); }
  };
  // personal_info: só a parte que o DOM falso não aciona (o campo de data). Mesmos
  // campos e mesma próxima etapa do original.
  flows.personal_info = async function () {
    try {
      const val = proxima('dataNasc');
      S.profile.dataNasc = val;
      const _dn = val.split('/');
      if (_dn.length === 3) {
        const _nascDate = new sandbox.Date(+_dn[2], +_dn[1] - 1, +_dn[0]);
        const _hoje = new sandbox.Date();
        let _age = _hoje.getFullYear() - _nascDate.getFullYear();
        if (_hoje.getMonth() < _nascDate.getMonth() || (_hoje.getMonth() === _nascDate.getMonth() && _hoje.getDate() < _nascDate.getDate())) _age--;
        if (_age >= 10 && _age <= 100) S.profile.idade = _age;
      }
      sandbox.go('pi_local');
    } catch (e) { falhar(e); }
  };
  // sc_niw_hab: seleção múltipla. Mesma gravação e mesma saída do original.
  flows.sc_niw_hab = async function () {
    try {
      const hab = ['Registro acadêmico oficial (diploma ou certificado)','Cartas comprovando 10+ anos de experiência em tempo integral','Licença ou certificação para exercer a profissão','Evidência de salário/remuneração que demonstre realizações relevantes e reconhecidas','Filiação a associações profissionais','Reconhecimento por contribuições significativas à indústria'];
      const keyMap = ['hab_diploma','hab_10anos','hab_licenca','hab_salario','hab_associacao','hab_reconhecimento'];
      const marcados = proxima('multipla');
      if (!Array.isArray(marcados)) throw new Error('sc_niw_hab espera uma lista');
      const sel = new Set(marcados.map(m => { const i = hab.indexOf(escolher(hab, m, 'sc_niw_hab')); return i; }));
      keyMap.forEach((k, i) => { S.profile[k] = sel.has(i); });
      if (S._skipEB1A === true) {
        flows._incluirSeCompativel('EB-2 NIW');
        sandbox.go('resultado');
        return;
      }
      sandbox.go('sc_eb1_intro');
    } catch (e) { falhar(e); }
  };
  const resultadoReal = flows.resultado;
  flows.resultado = async function () {
    try { await resultadoReal.call(flows); } catch (e) { falhar(e); return; }
    fim();
  };

  // Mesmo efeito de contact_name com o nome digitado.
  const limpo = String(fila.shift()).trim().replace(/\s{2,}/g, ' ');
  S.nome = limpo.split(' ')[0];
  S.profile.nomeCompleto = limpo;
  S.email = 'oraculo@exemplo.com';
  Promise.resolve().then(() => sandbox.go('path_select')).catch(falhar);

  const tempo = setTimeout(() => falhar(new Error(`oráculo parado em ${S.step}`)), 10000);
  await terminou;
  clearTimeout(tempo);
  if (erro) throw erro;
  if (fila.length) throw new Error(`sobraram ${fila.length} respostas no roteiro (fim em ${S.step}): ${JSON.stringify(fila)}`);
  const relatorio = guardado.visamatch_report ? JSON.parse(guardado.visamatch_report) : null;
  const localScores = {};
  for (const v of S.vistos) localScores[v] = sandbox.calcScore(v, S.profile);
  return {
    profile: JSON.parse(JSON.stringify(S.profile)),
    vistos: [...S.vistos],
    visto: S.visto,
    vistoFiltrado: vistoFiltrado === undefined ? null : vistoFiltrado,
    semPerfil: S._semPerfil === true,
    localScores,
    principal: relatorio ? (sandbox.vistoPrincipal(relatorio) || {}).visto : null,
    trilha,
    falas,
  };
}

module.exports = { rodarVisaMatch, existeVisaMatch, caminhoVisaMatch };
