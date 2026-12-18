// Listas e contas de data do fluxo, copiadas do VisaMatch (frontend/index.html @ 292dbd2).
// Os textos das opções são VALORES gravados em S.profile e lidos pelo mapeamento do
// HubSpot: não mudar uma vírgula sem mudar lá também.
// Diferença única: quem usa "hoje" recebe a data por parâmetro (testes com data fixa).

// Países com tratado de comércio e navegação com os EUA (E-2). O Brasil não tem.
export const PAISES_TRATADO = [
  'Portugal', 'Itália', 'Espanha', 'Canadá', 'Argentina',
  'Alemanha', 'França', 'México', 'Japão', 'Coreia do Sul',
];
export const PAISES_TRATADO_TXT = PAISES_TRATADO.join(', ');

// Mesma lista na trilha profissional e no diagnóstico (campo único grauFormacao).
export const GRAU_FORMACAO_OPCOES = [
  'Doutorado',
  'Mestrado',
  'Bacharelado/Licenciatura concluído há mais de 5 anos',
  'Bacharelado/Licenciatura concluído há menos de 5 anos',
  'Tecnólogo com mais de 10 anos de experiência',
  'Tecnólogo com menos de 10 anos de experiência',
  'Superior incompleto com mais de 10 anos',
  'Ensino Médio / Sem Formação Superior',
];

// Relação formação × atuação: o código é o dado de negócio, o texto é o que se lê.
export const AREA_FORMACAO_OPCOES = [
  { cod: 'direct', txt: 'Sim, atuo diretamente na minha área de formação' },
  { cod: 'different', txt: 'Não, atuo em uma área diferente da minha formação' },
  { cod: 'partial', txt: 'Parcialmente, minha atuação envolve apenas alguns aspectos da minha formação' },
  { cod: 'correlated', txt: 'Atuo em uma área diferente, mas correlacionada à minha formação acadêmica' },
];

// Gravado em emp1Nome por quem trabalha por conta própria.
export const EMP_CONTA_PROPRIA = 'Trabalho por conta própria / freelancer';

export const OPCOES_FUNDOS = ['Sim, tenho os fundos', 'Sim, mas prefiro parcelar', 'Talvez, preciso entender melhor', 'Não tenho disponibilidade'];
export const OPCOES_POSICAO = ['Fundador / Empreendedor', 'Sócio / Acionista', 'Executivo / Gerente', 'Funcionário com Conhecimento Especializado'];
export const OPCOES_FUNCIONARIOS = ['Menos de 5 funcionários', 'Entre 5 e 10 funcionários', 'Entre 11 e 50 funcionários', 'Mais de 50 funcionários'];
export const OPCOES_FATURAMENTO = ['Menos de R$ 1 milhão/ano', 'Entre R$ 1 e 2 milhões/ano', 'Entre R$ 2 e 5 milhões/ano', 'Acima de R$ 5 milhões/ano'];
export const OPCOES_INVESTIMENTO = ['Menos de US$ 25k', 'Entre US$ 26k e US$ 50k', 'Entre US$ 51k e US$ 100k', 'Acima de US$ 100 mil', 'Sem previsão de investimento'];
export const OPCOES_CRITERIO = ['Sim', 'Não', 'Não possuo, mas posso obter'];
export const OPCOES_SIM_NAO = ['Sim', 'Não'];

// sc_niw_hab: texto do botão → campo (mesma ordem do VisaMatch).
export const HABILIDADES_NIW = [
  { txt: 'Registro acadêmico oficial (diploma ou certificado)', campo: 'hab_diploma' },
  { txt: 'Cartas comprovando 10+ anos de experiência em tempo integral', campo: 'hab_10anos' },
  { txt: 'Licença ou certificação para exercer a profissão', campo: 'hab_licenca' },
  { txt: 'Evidência de salário/remuneração que demonstre realizações relevantes e reconhecidas', campo: 'hab_salario' },
  { txt: 'Filiação a associações profissionais', campo: 'hab_associacao' },
  { txt: 'Reconhecimento por contribuições significativas à indústria', campo: 'hab_reconhecimento' },
];

export const PROFISSOES = [
  'Engenheiro(a)', 'Médico(a)', 'Advogado(a)', 'Desenvolvedor(a) de Software',
  'Profissional de TI', 'Dentista', 'Médico(a) Veterinário', 'Arquiteto(a)',
  'Enfermeiro(a)', 'Engenheiro(a) Agrônomo', 'Piloto de aviação',
  'Empreendedor(a)', 'Professor(a) Universitário(a)', 'Nutricionista',
  'Fisioterapeuta', 'Contador(a)', 'Economista', 'Profissional de Marketing', 'Outra',
];

// Primeiro nome, para as saudações (fml do VisaMatch).
export function fml(n) { return n ? n.split(' ')[0] : ''; }

// Tira emojis e bandeiras de valores que vão para o banco e o CRM.
export function stripEmoji(s) {
  return String(s == null ? '' : s)
    .replace(/[\u{1F000}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{2190}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function grauFormacaoDe(p) {
  return (p && (p.grauFormacao || p.grauFormacaoDiag)) || '';
}
export function semFormacaoSuperior(p) {
  return /ensino m[eé]dio|sem forma[cç][aã]o/i.test(grauFormacaoDe(p));
}

export function parseMesAno(str, hoje = new Date()) {
  if (!str) return null;
  const s = str.trim().toLowerCase();
  if (s === 'atual' || s === 'present' || s === 'atualmente') return new Date(hoje.getTime());
  const m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) {
    const mo = parseInt(m[1], 10);
    if (mo < 1 || mo > 12) return null;
    return new Date(parseInt(m[2], 10), mo - 1, 1);
  }
  return null;
}

export function diffMeses(d1, d2) {
  return (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth());
}

export function somarExpMeses(p, hoje = new Date()) {
  let total = 0;
  const pares = [
    [p.emp1Entrada, p.emp1Saida],
    [p.emp2Entrada, p.emp2Saida],
    [p.emp3Entrada, p.emp3Saida],
  ];
  for (const [ent, sai] of pares) {
    const d1 = parseMesAno(ent, hoje);
    let d2 = parseMesAno(sai || 'atual', hoje);
    if (d1 && d1 > hoje) continue;
    if (d2 && d2 > hoje) d2 = hoje;
    if (d1 && d2 && d2 > d1) total += diffMeses(d1, d2);
  }
  return total;
}

// Data MM/AAAA dos widgets de curso e emprego: mês 01 a 12, ano plausível, nunca futura.
export function validaMesAno(v, hoje = new Date()) {
  const m = /^(\d{2})\/(\d{4})$/.exec(String(v || ''));
  if (!m) return 'Use o formato MM/AAAA.';
  const mo = +m[1], yr = +m[2];
  if (mo < 1 || mo > 12 || yr < 1940 || yr > 2035) return 'Data inválida, use MM/AAAA com mês entre 01 e 12.';
  if (yr > hoje.getFullYear() || (yr === hoje.getFullYear() && mo > hoje.getMonth() + 1)) {
    return 'Data no futuro, informe uma data até o mês atual.';
  }
  return null;
}

// Data de nascimento DD/MM/AAAA: dia e mês reais, idade entre 16 e 110 anos.
const IDADE_MIN = 16, IDADE_MAX = 110;
export function validaDataNascimento(v, hoje = new Date()) {
  const m = String(v || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 'Use o formato DD/MM/AAAA.';
  const dia = +m[1], mes = +m[2], ano = +m[3];
  if (mes < 1 || mes > 12) return 'Mês inválido, precisa estar entre 01 e 12.';
  if (dia < 1 || dia > 31) return 'Dia inválido, precisa estar entre 01 e 31.';
  const d = new Date(ano, mes - 1, dia);
  if (d.getFullYear() !== ano || d.getMonth() !== mes - 1 || d.getDate() !== dia) {
    return 'Essa data não existe no calendário.';
  }
  if (d > hoje) return 'A data de nascimento não pode estar no futuro.';
  let idade = hoje.getFullYear() - ano;
  if (hoje.getMonth() < mes - 1 || (hoje.getMonth() === mes - 1 && hoje.getDate() < dia)) idade--;
  if (idade > IDADE_MAX) return `Confira o ano: a data indica mais de ${IDADE_MAX} anos.`;
  if (idade < IDADE_MIN) return `Confira o ano: a data indica menos de ${IDADE_MIN} anos.`;
  return null;
}

// Idade gravada em S.profile.idade (só entre 10 e 100, como no VisaMatch).
export function idadeDe(dataNasc, hoje = new Date()) {
  const dn = String(dataNasc).split('/');
  if (dn.length !== 3) return null;
  const nasc = new Date(+dn[2], +dn[1] - 1, +dn[0]);
  let idade = hoje.getFullYear() - nasc.getFullYear();
  if (hoje.getMonth() < nasc.getMonth() || (hoje.getMonth() === nasc.getMonth() && hoje.getDate() < nasc.getDate())) idade--;
  return idade >= 10 && idade <= 100 ? idade : null;
}

// Opções de prazo de mudança: dependem do ano corrente.
export function opcoesPrazoMudanca(hoje = new Date()) {
  const ano = hoje.getFullYear();
  return [
    `Ainda este ano (${ano})`,
    `1º semestre de ${ano + 1}`,
    `2º semestre de ${ano + 1}`,
    `1º semestre de ${ano + 2}`,
    `2º semestre de ${ano + 2}`,
    'Ainda não sei',
  ];
}
