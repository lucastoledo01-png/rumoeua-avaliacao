// Copiado de support-liv/visamatch, frontend/index.html (calcScore, getClass, PESO_FORMACAO,
// codAreaFormacao, parceiroDoVisto) @ 4cbc9ba, 18/12/2026. Única mudança: export (ESM) e o
// rótulo de exibição do VisaFit ("Perfil Forte" etc.) ao lado da classificação do VisaMatch.
// Não editar a lógica: as notas devem bater com o VisaMatch.

export const PESO_FORMACAO = {'Doutorado':40,'Mestrado':35,'Bacharelado/Licenciatura concluído há mais de 5 anos':20,'Bacharelado/Licenciatura concluído há menos de 5 anos':(-35),'Tecnólogo com mais de 10 anos de experiência':15,'Tecnólogo com menos de 10 anos de experiência':0,'Superior incompleto com mais de 10 anos':(-15),'Superior incompleto com menos de 10 anos':(-30),'Sem formação acadêmica, mas com 10 anos de experiência':(-30),'Sem formação acadêmica e sem 10 anos de experiência':(-50)};

export function grauFormacaoDe(p) {
  return (p && (p.grauFormacao || p.grauFormacaoDiag)) || '';
}

export function codAreaFormacao(p) {
  if (p.areaAtuacaoFormacaoCod) return p.areaAtuacaoFormacaoCod;
  const s = String(p.areaAtuacaoFormacao || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!s) return '';
  if (s.includes('correlacionada')) return 'correlated';
  if (s.startsWith('parcial')) return 'partial';
  if (s.startsWith('sim')) return 'direct';
  if (s.startsWith('nao') || s.includes('diferente')) return 'different';
  return '';
}

export function calcScore(visto, p) {
  let s = 0;
  if (visto === 'EB-2 NIW') {
    const fMap = {'Sim, tenho os fundos':40,'Sim, mas prefiro parcelar':30,'Talvez, preciso entender melhor':20,'Não tenho disponibilidade':(-50)};
    s += fMap[p.fundos] || 0;
    s += PESO_FORMACAO[grauFormacaoDe(p)] || 0;
    ['niw_cartas','niw_palestras','niw_bancas','niw_reportagens','niw_artigos','niw_pesquisa','niw_premios','niw_cursos','niw_licencas'].forEach(k => { if (p[k] === 'Sim') s += 3; });
    ['hab_diploma','hab_10anos','hab_licenca','hab_salario','hab_associacao','hab_reconhecimento'].forEach(k => { if (p[k]) s += 3; });
    const profs = ['Engenheiro','Médico','Dentista','Veterinário','Advogado','Desenvolvedor','TI','Piloto','Analista'];
    const profsN = ['Arquiteto','Enfermeiro'];
    if (profs.some(x => (p.profissao||'').includes(x))) s += 5;
    if (profsN.some(x => (p.profissao||'').includes(x))) s -= 5;
    s += ({ direct: 5, different: -10, partial: 0, correlated: 0 })[codAreaFormacao(p)] || 0;
  } else if (visto === 'EB-1A') {
    const keys = ['eb1_premios','eb1_assoc','eb1_midia','eb1_avaliador','eb1_contrib','eb1_lideranca','eb1_salario','eb1_artes','eb1_exposicoes','eb1_artigos'];
    keys.forEach(k => {
      if (p[k] === 'Sim') s += 10;
      else if (p[k] === 'Não possuo, mas posso obter') s += 3;
    });
    s = Math.min(100, s);
  } else if (visto === 'O-1') {
    s += 10;
    const keys = ['o1_premios','o1_assoc','o1_midia','o1_avaliador','o1_contrib','o1_lideranca','o1_salario','o1_artes','o1_exposicoes','o1_artigos'];
    keys.forEach(k => { if (p[k] === 'Sim') s += 15; else if (p[k] === 'Não') s -= 10; });
  } else if (visto === 'L-1') {
    const posMap = {'Fundador / Empreendedor':25,'Sócio / Acionista':25,'Executivo / Gerente':25,'Funcionário com Conhecimento Especializado':15};
    s += posMap[p.posicao] || 0;
    const tamMap = {'Mais de 50 funcionários':25,'Entre 11 e 50 funcionários':10,'Entre 5 e 10 funcionários':(-25),'Menos de 5 funcionários':(-25)};
    s += tamMap[p.numFunc] || 0;
    const fatMap = {'Acima de R$ 5 milhões/ano':25,'Entre R$ 2 e 5 milhões/ano':20,'Entre R$ 1 e 2 milhões/ano':15,'Menos de R$ 1 milhão/ano':(-25)};
    s += fatMap[p.faturamento] || 0;
    s += 25;
    // Requisito legal: 1 ano contínuo na empresa fora dos EUA nos últimos 3 anos.
    if (p.l1UmAno === 'Não') return -50;
  } else if (visto === 'E-2') {
    s += p.tratado === 'Sim' ? 50 : -50;
    const invMap = {'Acima de US$ 100 mil':40,'Entre US$ 51k e US$ 100k':25,'Entre US$ 26k e US$ 50k':10,'Menos de US$ 25k':5,'Sem previsão de investimento':(-25)};
    s += invMap[p.investimento] || 0;
    if (p.tratado === 'Sim') s += 10;
  } else if (visto === 'Family Based') {
    s = 80;
  } else if (visto === 'H-1B') {
    s = 50;
  }
  return Math.max(-100, Math.min(100, s));
}

// Classificação do VisaMatch (Alta / Moderada / Em Desenvolvimento / Incompatível), mesma
// escala 70/40/0 para todos os vistos. `label` é o nome que o VisaFit mostra na tela.
const DISPLAY = { 'Alta': 'Perfil Forte', 'Moderada': 'Perfil Moderado', 'Em Desenvolvimento': 'Perfil em Desenvolvimento', 'Incompatível': 'Perfil Incompatível' };
export function getClass(score, visto) {
  const classificacao = score >= 70 ? 'Alta' : score >= 40 ? 'Moderada' : score >= 0 ? 'Em Desenvolvimento' : 'Incompatível';
  const partner = classificacao === 'Alta' || classificacao === 'Moderada' ? 'liv' : 'phoenix';
  return { classificacao, label: DISPLAY[classificacao], partner };
}

// Parceiro do VisaMatch: EB-1A vai para a LIV com 3 ou mais critérios em "Sim", os outros pela classificação.
// "phoenix" é nome histórico: hoje significa o conteúdo da Imigrar EUA, não a LIV.
const CHAVES_EB1 = ['premios','assoc','midia','avaliador','contrib','lideranca','salario','artes','exposicoes','artigos'].map(k => 'eb1_' + k);
export function parceiroDoVisto(visto, classificacao, profile) {
  if (visto === 'EB-1A') {
    const p = profile || {};
    return CHAVES_EB1.filter(k => p[k] === 'Sim').length >= 3 ? 'liv' : 'phoenix';
  }
  return (classificacao === 'Alta' || classificacao === 'Moderada') ? 'liv' : 'phoenix';
}
