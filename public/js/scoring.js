// Copiado sem alterar a lógica de developer-imigrareua/visamatchv2,
// backend/src/agents/scoring.js @ e16b4ab. Única mudança: module.exports → export (ESM).
// VISA_CRITERIA foi descartado (não é usado aqui). Não editar: as notas devem bater com o VisaMatch.
export function calcScore(visto, p) {
  let s = 0;

  if (visto === 'EB-2 NIW') {
    const grauMap = {
      'Doutorado': 40, 'Mestrado': 35,
      'Bacharelado/Licenciatura concluído há mais de 5 anos': 20,
      'Bacharelado/Licenciatura concluído há menos de 5 anos': -35,
      'Tecnólogo com mais de 10 anos de experiência': 15,
      'Tecnólogo com menos de 10 anos de experiência': 0,
      'Superior incompleto com mais de 10 anos': -15,
      'Superior incompleto com menos de 10 anos': -30,
      'Sem formação acadêmica, mas com 10 anos de experiência': -30,
      'Sem formação acadêmica e sem 10 anos de experiência': -50,
    };
    s += grauMap[p.grauFormacao] || 0;
    ['niw_cartas','niw_palestras','niw_bancas','niw_reportagens','niw_artigos',
     'niw_pesquisa','niw_premios','niw_cursos','niw_licencas'].forEach(k => {
      if (p[k] === 'Sim') s += 3;
    });
    ['hab_diploma','hab_10anos','hab_licenca','hab_salario','hab_associacao','hab_reconhecimento'].forEach(k => {
      if (p[k]) s += 3;
    });
    const profBonus = ['Engenheiro','Médico','Dentista','Veterinário','Advogado','Desenvolvedor','TI','Piloto','Analista'];
    const profMinus = ['Arquiteto','Enfermeiro'];
    if (p.profissao && profBonus.some(x => p.profissao.includes(x))) s += 5;
    if (p.profissao && profMinus.some(x => p.profissao.includes(x))) s -= 5;
    const fundosMap = {
      'Sim, tenho os fundos': 40, 'Sim, mas prefiro parcelar': 30,
      'Talvez, preciso entender melhor': 20, 'Não tenho disponibilidade': -50,
    };
    s += fundosMap[p.fundos] || 0;
  }

  if (visto === 'EB-1A') {
    const keys = ['eb1_premios','eb1_assoc','eb1_midia','eb1_avaliador','eb1_contrib',
                  'eb1_lideranca','eb1_salario','eb1_artes','eb1_exposicoes','eb1_artigos'];
    keys.forEach(k => {
      if (p[k] === 'Sim') s += 10;
      else if (p[k] === 'Não possuo, mas posso obter') s += 3;
    });
    s = Math.min(100, s);
  }

  if (visto === 'O-1') {
    s += 10;
    const keys = ['o1_premios','o1_assoc','o1_midia','o1_avaliador','o1_contrib',
                  'o1_lideranca','o1_salario','o1_artes','o1_exposicoes','o1_artigos'];
    keys.forEach(k => {
      if (p[k] === 'Sim') s += 15;
      else if (p[k] === 'Não') s -= 10;
    });
  }

  if (visto === 'L-1') {
    s += 25;
    const posMap = {'Fundador / Empreendedor':25,'Sócio / Acionista':25,'Executivo / Gerente':25,'Funcionário com Conhecimento Especializado':15};
    s += posMap[p.posicao] || 0;
    const tamMap = {'Mais de 50 funcionários':25,'Entre 11 e 50 funcionários':10,'Entre 5 e 10 funcionários':-25,'Menos de 5 funcionários':-25};
    s += tamMap[p.numFunc] || 0;
    const fatMap = {'Acima de R$ 5 milhões/ano':25,'Entre R$ 2 e 5 milhões/ano':20,'Entre R$ 1 e 2 milhões/ano':15,'Menos de R$ 1 milhão/ano':-25};
    s += fatMap[p.faturamento] || 0;
  }

  if (visto === 'E-2') {
    s += p.tratado === 'Sim' ? 50 : -50;
    const invMap = {'Acima de US$ 100 mil':40,'Entre US$ 51k e US$ 100k':25,'Entre US$ 26k e US$ 50k':10,'Menos de US$ 25k':5,'Sem previsão de investimento':-25};
    s += invMap[p.investimento] || 0;
    if (p.tratado === 'Sim') s += 10;
  }

  if (visto === 'Family Based' || visto === 'H-1B') s = 80;

  return Math.max(-100, Math.min(100, s));
}

export function getClass(score, visto) {
  if (visto === 'EB-1A') {
    if (score >= 50) return { label: 'Perfil Forte', partner: 'liv' };
    if (score >= 30) return { label: 'Perfil Moderado', partner: 'liv' };
    if (score >= 10) return { label: 'Perfil em Desenvolvimento', partner: 'phoenix' };
    return { label: 'Perfil Incompatível', partner: 'phoenix' };
  }
  if (score >= 70) return { label: 'Perfil Forte', partner: 'liv' };
  if (score >= 40) return { label: 'Perfil Moderado', partner: 'liv' };
  if (score >= 0)  return { label: 'Perfil em Desenvolvimento', partner: 'phoenix' };
  return { label: 'Perfil Incompatível', partner: 'phoenix' };
}
