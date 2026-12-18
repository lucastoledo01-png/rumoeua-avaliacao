// Relatório a partir do S do fluxo do VisaMatch (S.profile, S.vistos): notas dos 7
// vistos, badges, diagnóstico e texto do WhatsApp. Sem DOM. Mesma forma de dados que
// results.js (que continua servindo o relatório de exemplo da landing).
import { calcScore, getClass, parceiroDoVisto } from './scoring.js';
import { VISAS, BADGES, NOT_APPLICABLE, PENDING } from './results.js';
import { montarResultado } from './diagnostico.js';
import { grauFormacaoDe } from './fluxo-dados.js';

const CRITERIOS = ['premios', 'assoc', 'midia', 'avaliador', 'contrib', 'lideranca', 'salario', 'artes', 'exposicoes', 'artigos'];
const NIW = ['niw_cartas', 'niw_palestras', 'niw_bancas', 'niw_reportagens', 'niw_artigos', 'niw_pesquisa', 'niw_premios', 'niw_cursos', 'niw_licencas'];
const HAB = ['hab_diploma', 'hab_10anos', 'hab_licenca', 'hab_salario', 'hab_associacao', 'hab_reconhecimento'];

// Chaves de S.profile que alimentam cada visto: sem nenhuma delas, o visto fica "aguardando".
const ENTRADAS = {
  'EB-2 NIW': ['grauFormacao', 'fundos', ...NIW, ...HAB],
  'EB-1A': CRITERIOS.map(k => 'eb1_' + k),
  'O-1': CRITERIOS.map(k => 'o1_' + k),
  'L-1': ['posicao', 'numFunc', 'faturamento', 'l1UmAno'],
  'E-2': ['tratado', 'investimento'],
  'H-1B': ['respOpcaoTemporario'],
  'Family Based': ['familyTipo'],
};

const clamp = n => Math.max(0, Math.min(100, n));
const temValor = (p, k) => p[k] !== undefined && p[k] !== null && p[k] !== '';

// Durante a conversa: candidato é o que o fluxo já pôs em S.vistos (ou S.visto). No fim,
// valem os vistos filtrados do resultado (final.vistos) e o principal do VisaMatch.
export function notasDoPerfil(S, final = null) {
  const p = S.profile || {};
  const candidatos = new Set(final ? final.vistos : [...(S.vistos || []), ...(S.visto ? [S.visto] : [])]);
  const visas = VISAS.map(({ visto, group, title }) => {
    const raw = calcScore(visto, p);
    const respondido = ENTRADAS[visto].some(k => temValor(p, k));
    if (!candidatos.has(visto)) {
      if (respondido && raw < 0) {
        return { visto, group, title, raw, score: 0, label: 'Perfil Incompatível', classificacao: 'Incompatível', partner: null, applicable: false };
      }
      return { visto, group, title, raw, score: 0, label: respondido || final ? NOT_APPLICABLE : PENDING, partner: null, applicable: false, pending: !respondido && !final };
    }
    const { label, classificacao } = getClass(raw, visto);
    const partner = parceiroDoVisto(visto, classificacao, p);
    return { visto, group, title, raw, score: clamp(raw), label, classificacao, partner, applicable: raw >= 0 };
  });
  let top = null;
  if (final) {
    if (final.principal && !final.semPerfil) top = visas.find(v => v.visto === final.principal) ?? null;
  } else {
    for (const v of visas) if (v.applicable && (!top || v.raw > top.raw)) top = v;
  }
  return { visas, top };
}

// Resultado final (fim da conversa): filtro do VisaMatch + notas no formato do relatório.
export function resultadoFinal(S) {
  const final = S._final ?? montarResultado(S);
  return { final, ...notasDoPerfil(S, final) };
}

// ── Badges ────────────────────────────────────────────────────────
const sim = v => v === 'Sim';
const criterio = (p, k) => sim(p['o1_' + k]) || sim(p['eb1_' + k]);
const DONO = new Set(['Fundador / Empreendedor', 'Sócio / Acionista']);
const INVESTIMENTO_ALTO = new Set(['Acima de US$ 100 mil', 'Entre US$ 51k e US$ 100k']);
const REGRAS = {
  'doutor': p => grauFormacaoDe(p) === 'Doutorado',
  'mestre': p => grauFormacaoDe(p) === 'Mestrado',
  'veterano': p => p.tempoExp === 'Mais de 10 anos' || p.hab_10anos === true,
  'premiado': p => criterio(p, 'premios') || sim(p.niw_premios),
  'membro-de-elite': p => criterio(p, 'assoc'),
  'na-midia': p => criterio(p, 'midia') || sim(p.niw_reportagens),
  'jurado': p => criterio(p, 'avaliador') || sim(p.niw_bancas),
  'inovador': p => criterio(p, 'contrib'),
  'lider': p => criterio(p, 'lideranca'),
  'top-salario': p => criterio(p, 'salario'),
  'autor-publicado': p => criterio(p, 'artigos') || sim(p.niw_artigos),
  'bem-recomendado': p => sim(p.niw_cartas),
  'pesquisador': p => sim(p.niw_pesquisa),
  'palestrante': p => sim(p.niw_palestras),
  'licenciado': p => sim(p.niw_licencas) || p.hab_licenca === true,
  'empresario': p => DONO.has(p.posicao),
  'investidor': p => INVESTIMENTO_ALTO.has(p.investimento),
  'cidadao-do-tratado': p => sim(p.tratado),
  'familia-nos-eua': p => Boolean(p.familyTipo) && p.familyTipo !== 'Nenhum desses casos',
  'oferta-na-mao': () => false, // o fluxo do VisaMatch não pergunta por oferta de emprego
  'perfil-forte': (p, r) => r.visas.some(v => v.applicable && v.score >= 70),
  'multiplos-caminhos': (p, r) => r.visas.filter(v => v.applicable && v.score >= 40).length >= 3,
  'talento-extraordinario': (p, r) => (r.visas.find(v => v.visto === 'EB-1A' && v.applicable)?.raw ?? 0) >= 50,
};
export function badgesDoPerfil(S, notas) {
  const p = S.profile || {};
  return BADGES.filter(b => REGRAS[b.id]?.(p, notas)).map(b => b.id);
}

// ── Diagnóstico ───────────────────────────────────────────────────
const TITULO_CRITERIO = {
  premios: 'Prêmios de destaque', assoc: 'Associações seletivas', midia: 'Matérias na mídia',
  avaliador: 'Avaliador de outros profissionais', contrib: 'Contribuições originais',
  lideranca: 'Liderança em organização de destaque', salario: 'Remuneração acima da média',
  artes: 'Sucesso em artes performáticas', exposicoes: 'Exposições e mostras', artigos: 'Artigos acadêmicos',
};
const TITULO_NIW = {
  niw_cartas: 'Cartas de recomendação', niw_palestras: 'Palestras e eventos', niw_bancas: 'Bancas e avaliações',
  niw_reportagens: 'Reportagens e entrevistas', niw_artigos: 'Artigos publicados', niw_pesquisa: 'Projetos de pesquisa',
  niw_premios: 'Prêmios e reconhecimentos', niw_cursos: 'Cursos e treinamentos', niw_licencas: 'Registro em conselho ou certificação',
};
const TITULO_HAB = {
  hab_diploma: 'Diploma ou certificado oficial', hab_10anos: 'Cartas de 10+ anos de experiência',
  hab_licenca: 'Licença para exercer a profissão', hab_salario: 'Evidência de remuneração',
  hab_associacao: 'Filiação a associações profissionais', hab_reconhecimento: 'Reconhecimento na indústria',
};
const ACAO_CRITERIO = {
  premios: 'Inscreva o seu trabalho em prêmios da sua área, de alcance nacional ou internacional.',
  assoc: 'Busque associações que só aceitam membros por mérito ou indicação.',
  midia: 'Procure ser fonte em reportagens e entrevistas da sua área.',
  avaliador: 'Aceite convites para bancas, júris ou revisão de trabalhos.',
  contrib: 'Documente o impacto do seu trabalho original e quem o usa.',
  lideranca: 'Junte provas do seu papel crítico na organização (cartas, organogramas).',
  salario: 'Reúna comprovantes de remuneração e compare com a média da área.',
  artes: 'Reúna provas de bilheteria, vendas ou contratos.',
  exposicoes: 'Inscreva o seu trabalho em mostras e exposições reconhecidas.',
  artigos: 'Publique artigos em revistas ou publicações profissionais.',
};
const MAX = 5;

const PREFIXO = { 'EB-1A': 'eb1_', 'O-1': 'o1_' };

function classificarCriterios(p, topVisto) {
  const fortes = []; const lacunas = []; const podeObter = [];
  // Critérios de talento: os do visto principal primeiro.
  const ordem = PREFIXO[topVisto] ? [PREFIXO[topVisto], ...Object.values(PREFIXO).filter(x => x !== PREFIXO[topVisto])] : ['eb1_', 'o1_'];
  const vistos = new Set();
  for (const pre of ordem) {
    for (const k of CRITERIOS) {
      const v = p[pre + k];
      if (v === undefined || vistos.has(k)) continue;
      vistos.add(k);
      if (v === 'Sim') fortes.push(TITULO_CRITERIO[k]);
      else if (v === 'Não possuo, mas posso obter') podeObter.push(TITULO_CRITERIO[k]);
      else if (v === 'Não' && (pre === PREFIXO[topVisto])) lacunas.push(`${TITULO_CRITERIO[k]}: ainda sem evidência`);
    }
  }
  for (const k of NIW) {
    if (p[k] === 'Sim') fortes.push(TITULO_NIW[k]);
    else if (p[k] === 'Não' && topVisto === 'EB-2 NIW') lacunas.push(`${TITULO_NIW[k]}: ainda sem evidência`);
  }
  for (const k of HAB) if (p[k] === true) fortes.push(TITULO_HAB[k]);
  const grau = grauFormacaoDe(p);
  if (grau === 'Doutorado' || grau === 'Mestrado') fortes.unshift(`Formação: ${grau}`);
  if (p.tempoExp === 'Mais de 10 anos') fortes.push('Mais de 10 anos de experiência');
  if (sim(p.tratado)) podeObter.push('Cidadania de país com tratado E-2 (precisa ser comprovada)');
  if (p.l1UmAno === 'Sim') fortes.push('1 ano contínuo na empresa fora dos EUA');
  return { fortes, lacunas, podeObter };
}

function alertasDe(S, final, notas) {
  const p = S.profile || {};
  const top = notas.top?.visto ?? null;
  const lista = [];
  const add = (visto, texto) => lista.push({ visto, texto });
  if (final.semPerfil) add(null, 'Hoje nenhum visto está compatível com o seu perfil. O diagnóstico mostra o que dá para construir.');
  if (grauFormacaoDe(p) === 'Bacharelado/Licenciatura concluído há menos de 5 anos') add('EB-2 NIW', 'Graduação concluída há menos de 5 anos pesa contra no EB-2 NIW. Uma pós-graduação ou mais anos de experiência mudam esse quadro.');
  if (p.fundos === 'Não tenho disponibilidade') add(null, 'Hoje você não tem recursos disponíveis para o processo. Vale planejar os custos antes de dar entrada.');
  if (p.tratado === 'Não' && ENTRADAS['E-2'].some(k => temValor(p, k))) add('E-2', 'O E-2 exige cidadania de um país com tratado. O Brasil não tem tratado E-2.');
  if (final.vistos.includes('EB-1A')) {
    const n = CRITERIOS.filter(k => p['eb1_' + k] === 'Sim').length;
    if (n < 3) add('EB-1A', `O EB-1A pede evidência forte em pelo menos 3 critérios. Hoje você tem ${n}.`);
  }
  if (p.l1UmAno === 'Não') add('L-1', 'O L-1 exige 1 ano contínuo trabalhando na empresa fora dos EUA nos últimos 3 anos.');
  if (final.vistos.includes('H-1B')) add('H-1B', 'O H-1B depende de um empregador nos EUA e de sorteio anual: ter a oferta não garante o visto.');
  if (final.vistos.includes('Family Based')) add('Family Based', 'O tempo de espera do Green Card por família varia muito conforme o parentesco e a categoria.');
  if (final.notaPassaporte) add('E-2', 'O pedido de E-2 só pode ser aberto com o passaporte do país com tratado em mãos. Considere esse prazo.');
  return lista.sort((x, y) => Number(y.visto === top) - Number(x.visto === top)).map(a => a.texto);
}

// Quanto a nota do visto principal sobe se cada critério fraco virar "Sim" (mesmo calcScore).
function proximoNivelDe(p, top) {
  if (!top || top.score >= 100 || !PREFIXO[top.visto]) return [];
  const pre = PREFIXO[top.visto];
  const out = [];
  for (const k of CRITERIOS) {
    const atual = p[pre + k];
    if (atual === undefined || atual === 'Sim') continue;
    const para = clamp(calcScore(top.visto, { ...p, [pre + k]: 'Sim' }));
    if (para <= top.score) continue;
    out.push({ id: pre + k, titulo: TITULO_CRITERIO[k], visto: top.visto, de: top.score, para, acao: ACAO_CRITERIO[k] });
  }
  return out.sort((x, y) => (y.para - y.de) - (x.para - x.de)).slice(0, 3);
}

function proximoNivelNiw(p, top) {
  if (!top || top.visto !== 'EB-2 NIW' || top.score >= 100) return [];
  const out = [];
  for (const k of NIW) {
    if (p[k] !== 'Não') continue;
    const para = clamp(calcScore(top.visto, { ...p, [k]: 'Sim' }));
    if (para > top.score) out.push({ id: k, titulo: TITULO_NIW[k], visto: top.visto, de: top.score, para, acao: '' });
  }
  return out.slice(0, 3);
}

export function diagnosticoDoPerfil(S, { final, visas, top }) {
  const p = S.profile || {};
  const { fortes, lacunas, podeObter } = classificarCriterios(p, top?.visto ?? null);
  // Plano B: segundo da análise local (maior score primeiro), como no VisaMatch.
  const segundo = final.semPerfil ? null : final.analise.resultados.find(r => r.visto !== top?.visto);
  const b = segundo ? visas.find(v => v.visto === segundo.visto) : null;
  return {
    fortes: fortes.slice(0, MAX),
    lacunas: lacunas.slice(0, MAX),
    podeObter: podeObter.slice(0, MAX),
    alertas: alertasDe(S, final, { top }).slice(0, MAX),
    proximoNivel: [...proximoNivelDe(p, top), ...proximoNivelNiw(p, top)].slice(0, 3),
    planoB: b ? { visto: b.visto, title: b.title, score: b.score, label: b.label } : null,
  };
}

// ── Campos do topo do relatório ───────────────────────────────────
const CAMINHO_CURTO = {
  'Através do meu perfil profissional': 'Perfil profissional',
  'Através de familiares': 'Família',
  'Através de investimento': 'Investimento',
  'Não tenho certeza': 'Ainda decidindo',
};
export function camposDoPerfil(S) {
  const p = S.profile || {};
  return {
    nome: p.nomeCompleto || '',
    objetivo: CAMINHO_CURTO[p.caminhoPrincipal] ?? (p.caminhoPrincipal || ''),
    profissao: p.profissao || '',
    formacao: grauFormacaoDe(p),
  };
}

// ── WhatsApp do parceiro ──────────────────────────────────────────
export function textoWhatsapp({ S, top, diagnostico, marca = 'RumoEUA' }) {
  const p = S.profile || {};
  const linhas = [p.nomeCompleto ? `Olá! Meu nome é ${p.nomeCompleto}.` : 'Olá!'];
  const perfil = [p.profissao && `Atuo como ${p.profissao}`, grauFormacaoDe(p) && `formação: ${grauFormacaoDe(p)}`].filter(Boolean).join(', ');
  if (perfil) linhas.push(`${perfil}.`);
  linhas.push(top
    ? `Fiz a avaliação do ${marca} e o meu caminho foi o ${top.visto} (${top.title}), ${top.score > 0 ? `com nota ${top.score}, ` : ''}${top.label}.`
    : `Fiz a avaliação do ${marca} e ainda não tenho um visto compatível.`);
  const b = diagnostico?.planoB;
  if (b) linhas.push(b.score > 0 ? `Plano B: ${b.visto}, com nota ${b.score}.` : `Plano B: ${b.visto}.`);
  const fortes = (diagnostico?.fortes ?? []).slice(0, 3);
  if (fortes.length) linhas.push(`Pontos fortes: ${fortes.join(', ')}.`);
  linhas.push('Gostaria de iniciar o meu processo imigratório.');
  return linhas.join('\n');
}
