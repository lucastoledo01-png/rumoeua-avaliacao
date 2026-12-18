// Roteiros de paridade: cada um é uma conversa inteira (nome + respostas). Rodam no
// VisaMatch real (oraculo-visamatch.cjs) para gerar test/fixtures/paridade.json e no
// nosso motor (roteiro.js) no teste. Data fixa: 18/12/2026.

// Blocos que se repetem
const PESSOAL = ['15/03/1985', 'Brasil', 'Engenheiro(a)', 'Não', 'Sim, legalmente', '1º semestre de 2027', 'Sim, atuo diretamente'];
const ACADEMICO = ['USP', 'Engenharia Civil', '02/2003', 'Sim, concluí', '12/2007', 'Não'];
// Empresa atual desde 2010, sem segunda empresa, sem outras experiências, sem projetos.
const EXPERIENCIA = ['Acme Ltda', 'Tecnologia', 'Gerente de Projetos', '01/2010', 'atual', 'Não', 'Não tenho outras experiências', 'Não'];
const INTRO_CRITERIOS = ['Entendido, vamos lá!'];
const NIW_MISTO = ['Sim', 'Sim', 'Não', 'Não', 'Sim', 'Sim', 'Não', 'Sim', 'Sim'];
const NIW_TUDO_SIM = Array(9).fill('Sim');
const HAB_ALGUMAS = [['Registro acadêmico', 'Licença']];
const HAB_TODAS = [['Registro acadêmico', 'Cartas comprovando', 'Licença', 'Evidência de salário', 'Filiação', 'Reconhecimento por']];
const HAB_NENHUMA = [[]];
const C = 'Não possuo, mas posso obter';
// Ordem do EB-1A: midia, exposicoes, lideranca, salario, premios, assoc, avaliador, contrib, artes, artigos
const EB1_FRACO = ['Não', 'Não', 'Sim', 'Não', 'Não', 'Não', 'Sim', C, 'Não', 'Não'];
const EB1_FORTE = ['Sim', 'Não', 'Sim', 'Sim', 'Sim', C, 'Sim', 'Sim', 'Não', 'Sim'];
// Ordem do O-1: premios, midia, contrib, lideranca, salario, assoc, avaliador, artes, exposicoes, artigos
const O1_FORTE = ['Sim', 'Sim', 'Sim', 'Sim', 'Sim', 'Não', 'Sim', 'Não', 'Não', 'Sim'];
const O1_TUDO_NAO = Array(10).fill('Não');
const O1_MEDIO = ['Sim', C, 'Sim', 'Não', 'Sim', 'Não', 'Não', 'Não', 'Não', C];
const L1_FORTE = ['Executivo / Gerente', 'Sim', 'Acme Ltda', 'Mais de 50', 'Acima de R$ 5'];
const L1_SEM_UM_ANO = ['Sócio / Acionista', 'Não', 'Loja do Zé', 'Entre 11 e 50', 'Entre R$ 1 e 2'];
const FAMILY_DADOS = ['Sim, tenho os fundos', 'João Souza', 'Mary Smith', 'Cidadão dos EUA', 'Não está presente nos EUA'];

const PROF = ['Através do meu perfil profissional', 'Através da minha profissão'];
const GC_COMPLETO = (grau, exp, prazo, fundos) => [grau, exp, prazo, fundos];

export const ROTEIROS = [
  {
    id: 'niw-profissional',
    descricao: 'Trilha profissional, mestrado, EB-2 NIW + EB-1A, sem ampliar',
    respostas: ['Ana Souza', ...PROF, ...GC_COMPLETO('Mestrado', 'Mais de 10 anos', 'Estou disposto', 'Sim, tenho os fundos'), 'Não',
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS, ...EB1_FRACO,
      'Não', 'Não, não é o meu caso'],
  },
  {
    id: 'eb1a-com-l1-e-e2',
    descricao: 'Doutorado com EB-1A forte, gate pós EB-1A: empresa com operação nos EUA (L-1) e investimento com tratado (E-2)',
    respostas: ['Bruno Lima', ...PROF, ...GC_COMPLETO('Doutorado', 'Mais de 10 anos', 'Mais de 2 anos', 'Sim, mas prefiro parcelar'), 'Sim',
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_TUDO_SIM, ...HAB_TODAS, ...EB1_FORTE,
      'Sim', 'Já temos operação', ...L1_FORTE, 'Sim, tenho interesse', 'Acima de US$ 100 mil', 'Sim, já tenho negócio', 'Serviços ou consultoria'],
  },
  {
    id: 'eb1a-gate-planeja-abrir-sem-tratado',
    descricao: 'Gate pós EB-1A: planeja abrir operação, L-1 sem 1 ano, interesse em investir sem tratado',
    respostas: ['Carla Dias', ...PROF, ...GC_COMPLETO('Bacharelado/Licenciatura concluído há mais de 5 anos', 'Entre 5 e 10 anos', 'Estou disposto', 'Talvez'), 'Não',
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_NENHUMA, ...EB1_FORTE,
      'Sim', 'Planejamos abrir', ...L1_SEM_UM_ANO, 'Sim, tenho interesse'],
  },
  {
    id: 'o1-direto-sem-gc',
    descricao: 'Trabalho: realizações (O-1) e recusa o Green Card',
    respostas: ['Diego Alves', 'Através do meu perfil profissional', 'Através de alguma empresa', 'Possuo realizações',
      ...O1_FORTE, 'Não, quero finalizar'],
  },
  {
    id: 'o1-trabalho-para-gc',
    descricao: 'O-1 e depois Green Card completo (gate trabalho → GC)',
    respostas: ['Elisa Rocha', 'Através do meu perfil profissional', 'Através de alguma empresa', 'Possuo realizações',
      ...O1_FORTE, 'Sim, quero uma avaliação completa',
      ...GC_COMPLETO('Mestrado', 'Mais de 10 anos', 'Estou disposto', 'Sim, tenho os fundos'), 'Não',
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS],
  },
  {
    id: 'o1-fraco-gc-nao-elegivel',
    descricao: 'O-1 incompatível, aceita GC e cai em formação insuficiente (GC não elegível)',
    respostas: ['Fábio Nunes', 'Através do meu perfil profissional', 'Através de alguma empresa', 'Possuo realizações',
      ...O1_TUDO_NAO, 'Sim, quero uma avaliação completa', 'Ensino Médio'],
  },
  {
    id: 'l1-transferencia',
    descricao: 'L-1 por transferência, sem ampliar',
    respostas: ['Gabi Torres', 'Através do meu perfil profissional', 'Através de alguma empresa', 'transferido',
      ...L1_FORTE, 'Não, apenas este caminho'],
  },
  {
    id: 'l1-expansao-ampliada-gc-nao-elegivel',
    descricao: 'L-1 por abertura de empresa, amplia (E-2 sem tratado, O-1), GC com bacharelado recente',
    respostas: ['Hugo Melo', 'Através do meu perfil profissional', 'Através da abertura', 'expandir',
      ...L1_FORTE, 'Sim, quero avaliação completa', 'Não', 'Entre US$ 51k', 'Ainda não sei',
      ...O1_MEDIO, 'Bacharelado/Licenciatura concluído há menos de 5 anos'],
  },
  {
    id: 'l1-ampliado-com-tratado-gc',
    descricao: 'L-1 ampliado com tratado (L-1 + E-2 + O-1) e Green Card completo',
    respostas: ['Iara Prado', 'Através do meu perfil profissional', 'Através de alguma empresa', 'transferido',
      ...L1_FORTE, 'Sim, quero avaliação completa', 'Sim', 'Acima de US$ 100 mil', 'Estou pesquisando', 'Imóveis',
      ...O1_FORTE, ...GC_COMPLETO('Doutorado', 'Mais de 10 anos', 'Estou disposto', 'Sim, tenho os fundos'),
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_TUDO_SIM, ...HAB_TODAS],
  },
  {
    id: 'e2-com-tratado-curto',
    descricao: 'E-2 com tratado, passaporte em processo, sem ampliar',
    respostas: ['João Paulo Reis', 'Através de investimento', 'Sim, possuo', 'Ainda não', 'Acima de US$ 100 mil',
      'Sim, já tenho negócio', 'Franquia', 'Não, apenas este caminho'],
  },
  {
    id: 'e2-com-tratado-ampliado',
    descricao: 'E-2 com tratado ampliado: L-1 curto sem 1 ano, O-1 curto, Green Card completo',
    respostas: ['Karen Vaz', 'Através de investimento', 'Sim, possuo', 'Sim, já tenho', 'Entre US$ 26k',
      'Estou pesquisando', 'Restaurante', 'Sim, quero avaliação completa',
      'Sócio / Acionista', 'Não', 'Entre 5 e 10', 'Menos de R$ 1',
      'Sim', 'Não', C, 'Sim',
      ...GC_COMPLETO('Doutorado', 'Mais de 10 anos', 'Estou disposto', 'Não tenho disponibilidade'),
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS, ...EB1_FORTE],
  },
  {
    id: 'e2-sem-tratado-l1-o1-gc',
    descricao: 'Investimento sem tratado: L-1 (abrir operação), O-1, Green Card só EB-2 NIW',
    respostas: ['Lucas Prates', 'Através de investimento', 'Não possuo', 'Tenho empresa no Brasil', ...L1_FORTE,
      ...O1_MEDIO, 'Sim, quero avaliação completa', 'Sim, tenho os fundos',
      'Mestrado', 'Mais de 10 anos', 'Estou disposto',
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS],
  },
  {
    id: 'e2-sem-tratado-nada-compativel',
    descricao: 'Investimento sem tratado, sem empresa, O-1 tudo "Não", recusa GC: resultado mínimo',
    respostas: ['Marta Leal', 'Através de investimento', 'Não possuo', 'Nenhuma dessas', ...O1_TUDO_NAO, 'Não, seguir'],
  },
  {
    id: 'e2-sem-tratado-gc-pressa',
    descricao: 'Investimento sem tratado, O-1, aceita GC e tem pressa (GC não elegível)',
    respostas: ['Nina Costa', 'Através de investimento', 'Não possuo', 'Nenhuma dessas', ...O1_FORTE,
      'Sim, quero avaliação completa', 'Sim, tenho os fundos', 'Mestrado', 'Mais de 10 anos', 'menos de 2 anos'],
  },
  {
    id: 'family-casamento',
    descricao: 'Family Based por casamento, sem ampliar',
    respostas: ['Olga Brito', 'Através de familiares', 'Casamento', ...FAMILY_DADOS, 'Não, quero finalizar'],
  },
  {
    id: 'family-filho-maior',
    descricao: 'Family Based por filho maior de 21, amplia para O-1 (família → trabalho)',
    respostas: ['Paulo Gil', 'Através de familiares', 'Filho(a) maior de 21', ...FAMILY_DADOS, 'Sim, quero uma avaliação completa', ...O1_FORTE],
  },
  {
    id: 'family-pais',
    descricao: 'Family Based por pai ou mãe, amplia e O-1 incompatível',
    respostas: ['Rita Sá', 'Através de familiares', 'Meu pai ou mãe', 'Sim, mas prefiro parcelar', 'Rita Sá', 'José Sá',
      'Green Card Holder', 'Sem status definido', 'Sim, quero uma avaliação completa', ...O1_TUDO_NAO],
  },
  {
    id: 'family-f2a-ciente',
    descricao: 'Family Based F2A com aviso aceito',
    respostas: ['Sara Lins', 'Através de familiares', 'F2A', 'Sim, estou ciente', 'Talvez', 'Sara Lins', 'Tom Lins',
      'Green Card Holder', 'Visto não-imigratório', 'Não, quero finalizar'],
  },
  {
    id: 'family-f2a-outras-depois-nenhum',
    descricao: 'F2A pede outras possibilidades, depois "Nenhum desses casos", e segue pela trilha profissional',
    respostas: ['Teo Maia', 'Através de familiares', 'F2A', 'Prefiro conhecer outras', 'Através de familiares', 'Nenhum desses casos',
      ...PROF, ...GC_COMPLETO('Mestrado', 'Mais de 10 anos', 'Estou disposto', 'Sim, tenho os fundos'), 'Não',
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS, ...EB1_FRACO,
      'Não', 'Não, não é o meu caso'],
  },
  {
    id: 'h1b-direto',
    descricao: 'Pressa: graduado buscando emprego (H-1B), não amplia',
    respostas: ['Ugo Pires', ...PROF, 'Mestrado', 'Entre 5 e 10 anos', 'menos de 2 anos', 'Sou profissional graduado', 'Não, quero ver o resultado'],
  },
  {
    id: 'h1b-ampliado-niw',
    descricao: 'H-1B e depois avalia o Green Card sem patrocinador',
    respostas: ['Vera Cruz', ...PROF, 'Doutorado', 'Mais de 10 anos', 'menos de 2 anos', 'Sou profissional graduado', 'Sim, quero avaliar também',
      'Sim, quero avaliar esse caminho', 'Sim, tenho os fundos', 'Não',
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_TUDO_SIM, ...HAB_ALGUMAS, ...EB1_FRACO,
      'Não', 'Não, não é o meu caso'],
  },
  {
    id: 'pressa-conquistas-o1',
    descricao: 'Pressa com conquistas: vai ao O-1 e recusa GC',
    respostas: ['Wil Rosa', ...PROF, 'Mestrado', 'Mais de 10 anos', 'menos de 2 anos', 'Possuo conquistas', ...O1_MEDIO, 'Não, quero finalizar'],
  },
  {
    id: 'pressa-empresa-l1',
    descricao: 'Pressa com empresa com filial: L-1 e recusa ampliar',
    respostas: ['Xavier Luz', ...PROF, 'Mestrado', 'Mais de 10 anos', 'menos de 2 anos', 'Trabalho em empresa com filial', ...L1_FORTE, 'Não, apenas este caminho'],
  },
  {
    id: 'bacharel-recente-redireciona',
    descricao: 'Bacharelado há menos de 5 anos: redireciona a vistos de trabalho (L-1 expansão)',
    respostas: ['Yara Bento', ...PROF, 'Bacharelado/Licenciatura concluído há menos de 5 anos', 'expandir', ...L1_SEM_UM_ANO, 'Não, apenas este caminho'],
  },
  {
    id: 'recem-formado-redireciona-o1',
    descricao: 'Recém-formado: redireciona e escolhe realizações (O-1), aceita GC e cai no corte de novo',
    respostas: ['Zeca Moura', ...PROF, 'Mestrado', 'Menos de 3 anos', 'Possuo realizações', ...O1_FORTE, 'Sim, quero uma avaliação completa'],
  },
  {
    id: 'sem-formacao-com-conquistas',
    descricao: 'Sem formação superior, com conquistas: O-1',
    respostas: ['Alice Ramos', ...PROF, 'Ensino Médio', 'Sim, tenho conquistas', ...O1_FORTE, 'Não, quero finalizar'],
  },
  {
    id: 'sem-formacao-sem-conquistas',
    descricao: 'Sem formação e sem conquistas: off-ramp sem perfil',
    respostas: ['Breno Sales', ...PROF, 'Ensino Médio', 'Não tenho conquistas'],
  },
  {
    id: 'nao-sei-doutorado',
    descricao: '"Não tenho certeza": doutorado sem tratado segue a trilha do Green Card',
    respostas: ['Cíntia Mota', 'Não tenho certeza', 'Doutorado', 'Não', 'Mais de 10 anos', 'Estou disposto', 'Sim, tenho os fundos',
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS, ...EB1_FRACO,
      'Sim', 'Não, apenas no Brasil', 'Sim, tenho interesse'],
  },
  {
    id: 'nao-sei-sem-formacao-com-tratado',
    descricao: '"Não tenho certeza": sem formação, com tratado, vai ao investimento',
    respostas: ['Davi Neves', 'Não tenho certeza', 'Ensino Médio', 'Sim', 'Menos de US$ 25k', 'Ainda não sei', 'Não, apenas este caminho'],
  },
  {
    id: 'nao-sei-sem-perfil',
    descricao: '"Não tenho certeza": sem formação e sem tratado, resultado mínimo',
    respostas: ['Eva Campos', 'Não tenho certeza', 'Ensino Médio', 'Não'],
  },
  {
    id: 'campanha-niw-sem-formacao',
    descricao: 'Campanha EB2NIW (utm_campaign): sem formação segue as perguntas do NIW',
    utms: { utm_campaign: 'leads-EB2NIW-dez' },
    respostas: ['Fred Assis', ...PROF, 'Ensino Médio', 'Menos de 3 anos', 'menos de 2 anos', 'Não tenho disponibilidade', 'Não',
      ...PESSOAL, ...ACADEMICO, ...EXPERIENCIA, ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_NENHUMA, ...EB1_FRACO,
      'Não', 'Não, não é o meu caso'],
  },
  {
    id: 'conferencias-formacao-experiencia',
    descricao: 'Conferência da formação (confirma), outro país, profissão digitada, 3 empresas com lacuna invertida, correção de datas, projetos',
    respostas: ['Gil Duarte', ...PROF, 'Bacharelado/Licenciatura concluído há mais de 5 anos', 'Mais de 10 anos', 'Estou disposto', 'Sim, tenho os fundos', 'Não',
      '20/07/1990', 'Outro país', 'Portugal', 'Outra', 'Designer de produto', 'Sim', 'Sim, mas fiquei fora de status', 'Ainda não sei', 'Atuo em uma área diferente, mas correlacionada',
      'UFRJ', 'Design', '02/2018', 'Sim, concluí', '06/2023', 'Confirmar, a data está correta',
      'Sim', 'PUC', 'MBA', 'Pós-Graduação', '03/2024', 'Ainda estou cursando',
      'Trabalho por conta própria / freelancer', 'Design', 'Designer', '01/2021', 'atual',
      'Sim', 'Beta SA', 'Varejo', 'Analista', '03/2023', '05/2024',
      'Sim', 'Gama ME', 'Serviços', 'Estagiário', '01/2026', '06/2026', 'Não tenho outras experiências',
      'Tenho outras experiências não listadas', 'Freelas de design entre 2012 e 2018',
      'Fiz um mestrado fora',
      'Sim', 'Redesenho de um app com 1 milhão de usuários',
      ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS, ...EB1_FRACO, 'Não', 'Não, não é o meu caso'],
  },
  {
    id: 'conferencias-corrigir',
    descricao: 'Conferência da formação corrigindo a seleção, e correção das datas da empresa',
    respostas: ['Helena Faria', ...PROF, 'Bacharelado/Licenciatura concluído há mais de 5 anos', 'Mais de 10 anos', 'Estou disposto', 'Sim, tenho os fundos', 'Não',
      ...PESSOAL, 'UFMG', 'Direito', '02/2019', 'Sim, concluí', '12/2023', 'Corrigir a seleção anterior', 'Mestrado', 'Não',
      'Firma X', 'Jurídico', 'Advogada', '01/2024', 'atual', 'Sim', 'Firma Y', 'Jurídico', 'Estagiária', '01/2022', '12/2023', 'Não',
      'Não tenho outras experiências', 'Quero corrigir as datas', 'Firma X', '01/2012', 'atual', 'Não',
      ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS, ...EB1_FRACO, 'Não', 'Não, não é o meu caso'],
  },
  {
    id: 'segundo-curso-e-experiencias-digitadas',
    descricao: 'Segundo curso concluído e outras experiências digitadas (pula a conferência dos anos)',
    respostas: ['Igor Sena', ...PROF, 'Mestrado', 'Mais de 10 anos', 'Estou disposto', 'Sim, tenho os fundos', 'Não',
      ...PESSOAL, 'USP', 'Engenharia', '02/2010', 'Sim, concluí', '12/2014', 'Sim', 'FGV', 'MBA', 'Pós-Graduação', '03/2015', 'Sim, concluí', '12/2016',
      'Firma X', 'Tecnologia', 'Engenheiro', '01/2020', 'atual', 'Não', 'Consultoria autônoma em 2017 e 2018', 'Não',
      ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS, ...EB1_FRACO, 'Não', 'Não, não é o meu caso'],
  },
  {
    id: 'conferencia-anos-confirmada',
    descricao: 'Anos declarados não batem com as datas e a pessoa confirma que estão corretas',
    respostas: ['Joana Reis', ...PROF, 'Mestrado', 'Mais de 10 anos', 'Estou disposto', 'Sim, tenho os fundos', 'Não',
      ...PESSOAL, ...ACADEMICO.slice(0, 5), 'Não',
      'Firma X', 'Tecnologia', 'Engenheira', '01/2020', 'atual', 'Não', 'Não tenho outras experiências', 'As informações estão corretas', 'Não',
      ...INTRO_CRITERIOS, ...NIW_MISTO, ...HAB_ALGUMAS, ...EB1_FRACO, 'Não', 'Não, não é o meu caso'],
  },
];
