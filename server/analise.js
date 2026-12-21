// Aba Análise do painel: transforma as conversas (completas e parciais) em números.
// - Abandono: em que etapa e em que pergunta quem não terminou parou, no geral e por rota.
// - Perfil: profissão, formação, área, experiência, onde mora, prazo, idade e origem,
//   cada um com quantas conversas começaram, quantas terminaram e a taxa de conclusão.
import { grauFormacaoDe } from '../public/js/fluxo-dados.js';

const LIMITE = 12;

// Nomes legíveis das etapas mais comuns. As demais aparecem pela pergunta registrada.
const ETAPAS = {
  contact_name: 'Nome (primeira pergunta)',
  path_select: 'Escolha do caminho',
  lead: 'Contato (e-mail e WhatsApp)',
};

const limpa = v => String(v ?? '').replace(/\s+/g, ' ').trim();
// Profissão digitada livre: junta "engenheiro", "Engenheiro " e "ENGENHEIRO".
const chaveTexto = v => limpa(v).toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const capital = v => { const t = limpa(v); return t ? t[0].toLocaleUpperCase('pt-BR') + t.slice(1) : t; };

function faixaIdade(idade) {
  const n = Number(idade);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 25) return 'Até 24';
  if (n < 35) return '25 a 34';
  if (n < 45) return '35 a 44';
  if (n < 55) return '45 a 54';
  return '55 ou mais';
}

const DIMENSOES = [
  ['rota', 'Rota escolhida', s => s.profile?.caminhoPrincipal],
  ['formacao', 'Formação', s => grauFormacaoDe(s.profile || {})],
  ['area', 'Área da formação', s => s.profile?.areaAtuacaoFormacao],
  ['profissao', 'Profissão', s => s.profile?.profissao, { livre: true }],
  ['experiencia', 'Tempo de experiência', s => s.profile?.tempoExp],
  ['mora', 'Onde mora', s => s.profile?.localMora, { livre: true }],
  ['prazo', 'Quando quer se mudar', s => s.profile?.prazoMudanca],
  ['idade', 'Idade', s => faixaIdade(s.profile?.idade)],
  ['visto', 'Visto em análise ao sair ou concluir', s => s.answers?.visto],
  ['origem', 'Origem (utm_source)', s => s.utm?.utm_source || 'Direto ou sem UTM'],
];

function contar(sessoes, pegar, { livre = false } = {}) {
  const mapa = new Map();
  let semResposta = 0;
  for (const s of sessoes) {
    const bruto = limpa(pegar(s));
    if (!bruto) { semResposta++; continue; }
    const chave = livre ? chaveTexto(bruto) : bruto;
    const item = mapa.get(chave) || { valor: livre ? capital(bruto) : bruto, total: 0, concluidas: 0 };
    item.total++;
    if (s.status === 'completo') item.concluidas++;
    mapa.set(chave, item);
  }
  const itens = [...mapa.values()].sort((a, b) => b.total - a.total || a.valor.localeCompare(b.valor));
  const topo = itens.slice(0, LIMITE);
  const resto = itens.slice(LIMITE);
  if (resto.length) topo.push({ valor: `Outros (${resto.length})`, total: resto.reduce((n, i) => n + i.total, 0), concluidas: resto.reduce((n, i) => n + i.concluidas, 0) });
  return { itens: topo.map(i => ({ ...i, taxa: taxa(i.concluidas, i.total) })), semResposta };
}

const taxa = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

function abandono(parciais) {
  const mapa = new Map();
  for (const s of parciais) {
    const etapa = s.etapa || 'contact_name';
    const item = mapa.get(etapa) || { etapa, rotulo: ETAPAS[etapa] || '', perguntas: new Map(), n: 0 };
    item.n++;
    const p = limpa(s.answers?.pergunta);
    if (p) item.perguntas.set(p, (item.perguntas.get(p) || 0) + 1);
    mapa.set(etapa, item);
  }
  return [...mapa.values()]
    .sort((a, b) => b.n - a.n)
    .map(({ perguntas, ...i }) => ({
      ...i,
      pergunta: [...perguntas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '',
      pct: taxa(i.n, parciais.length),
    }));
}

// Dia no fuso de Brasília (AAAA-MM-DD), para a série diária.
const diaBR = iso => new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 10);

function serieDiaria(sessoes, leads, dias) {
  const datas = [...sessoes, ...leads].map(x => x.created_at).filter(Boolean).map(diaBR).sort();
  if (!datas.length) return [];
  const hoje = diaBR(new Date().toISOString());
  const corte = dias ? diaBR(new Date(Date.now() - (dias - 1) * 864e5).toISOString()) : datas[0];
  const mapa = new Map();
  // Um ponto por dia, do primeiro dia com dados (ou do início do período) até hoje.
  for (let d = Date.parse(`${corte > datas[0] ? corte : datas[0]}T00:00:00Z`); ; d += 864e5) {
    const dia = new Date(d).toISOString().slice(0, 10);
    if (dia > hoje || mapa.size >= 400) break;
    mapa.set(dia, { dia, conversas: 0, leads: 0, qualificados: 0 });
  }
  for (const s of sessoes) { const d = mapa.get(diaBR(s.created_at)); if (d) d.conversas++; }
  for (const l of leads) {
    const d = mapa.get(diaBR(l.created_at));
    if (d) { d.leads++; if (l.partner === 'liv') d.qualificados++; }
  }
  return [...mapa.values()];
}

function porOrigem(sessoes, leads, chave, vazio) {
  const mapa = new Map();
  const item = v => { const k = limpa(v) || vazio; if (!mapa.has(k)) mapa.set(k, { valor: k, conversas: 0, leads: 0, qualificados: 0 }); return mapa.get(k); };
  for (const s of sessoes) item(s.utm?.[chave]).conversas++;
  for (const l of leads) { const i = item(l.utm?.[chave]); i.leads++; if (l.partner === 'liv') i.qualificados++; }
  const itens = [...mapa.values()].sort((a, b) => b.conversas - a.conversas || b.leads - a.leads);
  const topo = itens.slice(0, 8);
  const resto = itens.slice(8);
  if (resto.length) topo.push(resto.reduce((o, i) => ({ ...o, conversas: o.conversas + i.conversas, leads: o.leads + i.leads, qualificados: o.qualificados + i.qualificados }), { valor: `Outros (${resto.length})`, conversas: 0, leads: 0, qualificados: 0 }));
  return topo.map(i => ({ ...i, conversao: taxa(i.leads, i.conversas) }));
}

export function analisar(sessoes = [], leads = [], { dias = 0 } = {}) {
  const fimPerguntas = s => s.status === 'completo' || s.answers?.fim === true;
  const qualificados = leads.filter(l => l.partner === 'liv').length;
  const etapasFunil = [
    ['Iniciaram a conversa', sessoes.length],
    ['Escolheram um caminho', sessoes.filter(s => limpa(s.profile?.caminhoPrincipal)).length],
    ['Viram o resultado', sessoes.filter(fimPerguntas).length],
    ['Deixaram o contato', leads.length],
    ['Qualificados para a LIV', qualificados],
  ];
  const funil = etapasFunil.map(([etapa, n], i) => ({
    etapa, n,
    doTotal: taxa(n, etapasFunil[0][1]),
    daAnterior: i ? taxa(n, etapasFunil[i - 1][1]) : 100,
  }));
  const vistoMap = new Map();
  for (const l of leads) { const v = limpa(l.visto) || 'Sem perfil definido'; const o = vistoMap.get(v) || { valor: v, leads: 0, qualificados: 0 }; o.leads++; if (l.partner === 'liv') o.qualificados++; vistoMap.set(v, o); }
  return {
    ...analisarSessoes(sessoes),
    funil,
    leadsTotais: { leads: leads.length, qualificados, taxaQualificacao: taxa(qualificados, leads.length) },
    diario: serieDiaria(sessoes, leads, dias),
    origem: porOrigem(sessoes, leads, 'utm_source', 'Direto ou sem UTM'),
    campanha: porOrigem(sessoes, leads, 'utm_campaign', 'Sem campanha'),
    vistos: [...vistoMap.values()].sort((a, b) => b.leads - a.leads),
  };
}

function analisarSessoes(sessoes = []) {
  const concluidas = sessoes.filter(s => s.status === 'completo');
  const parciais = sessoes.filter(s => s.status !== 'completo');
  const rotas = new Map();
  for (const s of parciais) {
    const rota = limpa(s.profile?.caminhoPrincipal) || 'Ainda sem rota (parou antes de escolher)';
    rotas.set(rota, [...(rotas.get(rota) || []), s]);
  }
  return {
    totais: { iniciadas: sessoes.length, concluidas: concluidas.length, parciais: parciais.length, conclusao: taxa(concluidas.length, sessoes.length) },
    abandono: abandono(parciais).slice(0, 20),
    abandonoPorRota: [...rotas.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([rota, lista]) => ({ rota, parciais: lista.length, etapas: abandono(lista).slice(0, 5) })),
    perfil: DIMENSOES.map(([id, titulo, pegar, opts]) => ({ id, titulo, ...contar(sessoes, pegar, opts) })),
  };
}
