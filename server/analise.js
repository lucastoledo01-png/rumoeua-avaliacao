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

export function analisar(sessoes = []) {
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
