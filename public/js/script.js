// Roteiro da avaliação: blocos, perguntas e mensagens do guia (Lucas).
// Os `value` das opções de formação, profissão, fundos e negócios são as strings
// exatas que o calcScore do VisaMatch lê. Não trocar sem rodar `npm test`.
// Rascunho de texto: passa por revisão jurídica depois da v1.

export const BLOCKS = [
  { id: 'perfil', title: 'Perfil' },
  { id: 'reconhecimento', title: 'Reconhecimento' },
  { id: 'carreira', title: 'Carreira' },
  { id: 'negocios', title: 'Negócios' },
  { id: 'vinculos', title: 'Vínculos' },
];

const SIM_CONSIGO_NAO = (sim, consigo, nao = 'Não') => [
  { value: 'sim', label: sim },
  { value: 'consigo', label: consigo },
  { value: 'nao', label: nao },
];

const SIM_NAO = (sim = 'Sim', nao = 'Não') => [
  { value: 'sim', label: sim },
  { value: 'nao', label: nao },
];

const TIERS = (a, b, c, d = 'Não') => [
  { value: 'A', label: a },
  { value: 'B', label: b },
  { value: 'C', label: c },
  { value: 'D', label: d },
];

const isArtist = a => a.profissao === 'Artes';
const hasCompany = a => a.n_empresa === 'sim';
const hasTreaty = a => a.n_tratado === 'sim';
const hasDegree = a => !!a.formacao && a.formacao !== 'Ensino Médio / Sem Formação Superior';

export const QUESTIONS = [
  // ── Bloco 1 · Perfil ────────────────────────────────────────────
  {
    id: 'nome', block: 'perfil', type: 'text', title: 'Nome',
    prompt: 'Pra começar: como você se chama?',
    placeholder: 'Seu nome', minLength: 2, maxLength: 60,
  },
  {
    id: 'objetivo', block: 'perfil', type: 'single', title: 'Objetivo',
    prompt: 'O que te leva aos Estados Unidos, {nome}?',
    options: [
      { value: 'trabalhar', label: 'Trabalhar na minha área' },
      { value: 'empreender', label: 'Abrir ou expandir um negócio' },
      { value: 'investir', label: 'Investir' },
      { value: 'familia', label: 'Morar perto da família' },
      { value: 'explorar', label: 'Ainda estou explorando' },
    ],
  },
  {
    id: 'profissao', block: 'perfil', type: 'single', title: 'Área', layout: 'grid',
    prompt: 'Qual é a sua área de atuação?',
    options: [
      { value: 'Engenheiro', label: 'Engenharia' },
      { value: 'Médico', label: 'Medicina' },
      { value: 'Dentista', label: 'Odontologia' },
      { value: 'Veterinário', label: 'Veterinária' },
      { value: 'Advogado', label: 'Direito' },
      { value: 'Desenvolvedor / TI', label: 'Tecnologia' },
      { value: 'Piloto', label: 'Aviação' },
      { value: 'Analista', label: 'Dados e Finanças' },
      { value: 'Arquiteto', label: 'Arquitetura' },
      { value: 'Enfermeiro', label: 'Enfermagem' },
      { value: 'Marketing', label: 'Marketing e Comunicação' },
      { value: 'Gestão', label: 'Gestão e Negócios' },
      { value: 'Educação', label: 'Educação e Pesquisa' },
      { value: 'Artes', label: 'Artes, Esportes e Entretenimento' },
      { value: 'Outra', label: 'Outra' },
    ],
  },
  {
    id: 'formacao', block: 'perfil', type: 'single', title: 'Formação', layout: 'grid',
    prompt: 'E a sua formação? Escolha a opção mais próxima.',
    options: [
      { value: 'Doutorado', label: 'Doutorado' },
      { value: 'Mestrado', label: 'Mestrado' },
      { value: 'Bacharelado/Licenciatura concluído há mais de 5 anos', label: 'Graduação concluída há mais de 5 anos' },
      { value: 'Bacharelado/Licenciatura concluído há menos de 5 anos', label: 'Graduação concluída há menos de 5 anos' },
      { value: 'Tecnólogo com mais de 10 anos de experiência', label: 'Tecnólogo, com 10+ anos de experiência' },
      { value: 'Tecnólogo com menos de 10 anos de experiência', label: 'Tecnólogo, com menos de 10 anos de experiência' },
      { value: 'Superior incompleto com mais de 10 anos', label: 'Superior incompleto, com 10+ anos de experiência' },
      { value: 'Ensino Médio / Sem Formação Superior', label: 'Ensino médio, sem curso superior' },
    ],
  },
  {
    // Mesma pergunta do VisaMatch (AREA_FORMACAO_OPCOES): pesa só no EB-2 NIW.
    id: 'area_formacao', block: 'perfil', type: 'single', title: 'Atuação e formação',
    prompt: 'Como o seu trabalho de hoje se relaciona com a sua formação?',
    options: [
      { value: 'direct', label: 'Atuo diretamente na minha área de formação' },
      { value: 'correlated', label: 'Atuo numa área diferente, mas ligada à minha formação' },
      { value: 'partial', label: 'Uso só alguns aspectos da minha formação' },
      { value: 'different', label: 'Atuo numa área diferente da minha formação' },
    ],
    showIf: hasDegree,
  },

  // ── Bloco 2 · Reconhecimento (A/B/C/D) ──────────────────────────
  {
    id: 't_premios', block: 'reconhecimento', type: 'single', tiers: true, title: 'Prêmios',
    prompt: 'Você já recebeu prêmios ou reconhecimentos pelo seu trabalho?',
    options: TIERS('Sim, de alcance nacional ou internacional', 'Sim, locais ou dentro da empresa', 'Ainda não, mas consigo conquistar'),
  },
  {
    id: 't_assoc', block: 'reconhecimento', type: 'single', tiers: true, title: 'Associações',
    prompt: 'Faz parte de alguma associação que só aceita quem tem destaque na área?',
    options: TIERS('Sim, uma associação seletiva de peso', 'Sim, uma associação profissional comum', 'Ainda não, mas consigo entrar'),
  },
  {
    id: 't_midia', block: 'reconhecimento', type: 'single', tiers: true, title: 'Mídia',
    prompt: 'Já saíram reportagens ou entrevistas sobre você ou o seu trabalho?',
    options: TIERS('Sim, em veículos de grande alcance', 'Sim, em veículos menores ou do setor', 'Ainda não, mas tenho como conseguir'),
  },
  {
    id: 't_avaliador', block: 'reconhecimento', type: 'single', tiers: true, title: 'Avaliador',
    prompt: 'Já avaliou o trabalho de outras pessoas? Vale banca, júri, comitê ou revisão de artigos.',
    options: TIERS('Sim, várias vezes ou em bancas importantes', 'Sim, algumas vezes', 'Ainda não, mas tenho convites ou contatos'),
  },
  {
    id: 't_contrib', block: 'reconhecimento', type: 'single', tiers: true, title: 'Contribuição original',
    prompt: 'Você criou algo original que fez diferença na sua área? Método, produto, patente ou pesquisa.',
    options: TIERS('Sim, e é usado ou citado por outros', 'Sim, com impacto mais restrito', 'Estou desenvolvendo'),
  },
  {
    id: 't_lideranca', block: 'reconhecimento', type: 'single', tiers: true, title: 'Liderança',
    prompt: 'Já teve um papel de liderança ou papel crítico numa organização de destaque?',
    options: TIERS('Sim, numa organização reconhecida', 'Sim, numa organização menor', 'Ainda não, mas estou a caminho'),
  },
  {
    id: 't_salario', block: 'reconhecimento', type: 'single', tiers: true, title: 'Remuneração',
    prompt: 'A sua remuneração é comprovadamente acima da média da sua área?',
    options: TIERS('Sim, bem acima', 'Um pouco acima', 'Ainda não, mas deve chegar lá'),
  },
  {
    id: 't_artigos', block: 'reconhecimento', type: 'single', tiers: true, title: 'Artigos',
    prompt: 'Já publicou artigos de sua autoria? Revistas científicas, profissionais ou imprensa.',
    options: TIERS('Sim, em revistas reconhecidas', 'Sim, em blogs ou veículos menores', 'Ainda não, mas tenho material para publicar'),
  },
  {
    id: 't_artes', block: 'reconhecimento', type: 'single', tiers: true, title: 'Sucesso comercial',
    prompt: 'O seu trabalho artístico já teve sucesso comercial comprovado? Bilheteria, vendas, streams ou contratos.',
    options: TIERS('Sim, expressivo', 'Sim, moderado', 'Ainda não, mas está crescendo'),
    showIf: isArtist,
  },
  {
    id: 't_exposicoes', block: 'reconhecimento', type: 'single', tiers: true, title: 'Exposições',
    prompt: 'O seu trabalho já foi exibido em mostras, festivais ou exposições importantes?',
    options: TIERS('Sim, em eventos de destaque', 'Sim, em eventos menores', 'Ainda não, mas tenho inscrições ou convites'),
    showIf: isArtist,
  },

  // ── Bloco 3 · Carreira ──────────────────────────────────────────
  {
    id: 'c_cartas', block: 'carreira', type: 'single', title: 'Cartas de recomendação',
    prompt: 'Você tem, ou conseguiria, cartas de recomendação de pessoas relevantes na sua área?',
    options: SIM_CONSIGO_NAO('Tenho', 'Consigo'),
  },
  {
    id: 'c_pesquisa', block: 'carreira', type: 'single', title: 'Pesquisa',
    prompt: 'Já participou de projetos de pesquisa na sua área?',
    options: SIM_CONSIGO_NAO('Sim', 'Ainda não, mas consigo'),
  },
  {
    id: 'c_palestras', block: 'carreira', type: 'single', title: 'Palestras e eventos',
    prompt: 'Já deu palestras ou ajudou a organizar eventos da sua área?',
    options: SIM_CONSIGO_NAO('Sim', 'Ainda não, mas consigo'),
  },
  {
    id: 'c_cursos', block: 'carreira', type: 'single', title: 'Cursos',
    prompt: 'Tem certificados de cursos ou treinamentos na sua área?',
    options: SIM_CONSIGO_NAO('Sim', 'Ainda não, mas consigo'),
  },
  {
    id: 'c_licenca', block: 'carreira', type: 'single', title: 'Licença profissional',
    prompt: 'Tem registro em conselho (CREA, CRM, OAB…) ou alguma certificação reconhecida?',
    options: SIM_CONSIGO_NAO('Sim', 'Ainda não, mas consigo'),
  },
  {
    id: 'c_habilidades', block: 'carreira', type: 'multi', title: 'Habilidades',
    prompt: 'Quais destes você tem? Pode marcar mais de um.',
    options: [
      { value: 'diploma', label: 'Diploma de graduação' },
      { value: 'dez_anos', label: '10 anos ou mais de experiência na área' },
      { value: 'reconhecimento', label: 'Reconhecimento formal por conquistas (títulos, homenagens)' },
      { value: 'nenhum', label: 'Nenhum destes', exclusive: true },
    ],
  },

  // ── Bloco 4 · Negócios ──────────────────────────────────────────
  {
    id: 'n_empresa', block: 'negocios', type: 'single', title: 'Empresa fora dos EUA',
    prompt: 'Você trabalha numa empresa fora dos EUA, como dono, sócio, executivo ou funcionário?',
    options: SIM_NAO(),
  },
  {
    id: 'n_posicao', block: 'negocios', type: 'single', title: 'Papel na empresa',
    prompt: 'Qual é o seu papel nessa empresa?',
    options: [
      { value: 'Fundador / Empreendedor', label: 'Fundador(a) ou empreendedor(a)' },
      { value: 'Sócio / Acionista', label: 'Sócio(a) ou acionista' },
      { value: 'Executivo / Gerente', label: 'Executivo(a) ou gerente' },
      { value: 'Funcionário com Conhecimento Especializado', label: 'Funcionário(a) com conhecimento especializado' },
    ],
    showIf: hasCompany,
  },
  {
    // Requisito legal do L-1, igual ao VisaMatch (path_l1_um_ano): "Não" zera o L-1.
    id: 'n_um_ano', block: 'negocios', type: 'single', title: '1 ano na empresa',
    prompt: 'Você trabalhou pelo menos 1 ano, sem interrupção, nessa empresa nos últimos 3 anos?',
    options: SIM_NAO(),
    showIf: hasCompany,
  },
  {
    id: 'n_funcionarios', block: 'negocios', type: 'single', title: 'Funcionários',
    prompt: 'Quantos funcionários a empresa tem?',
    options: [
      { value: 'Mais de 50 funcionários', label: 'Mais de 50' },
      { value: 'Entre 11 e 50 funcionários', label: 'De 11 a 50' },
      { value: 'Entre 5 e 10 funcionários', label: 'De 5 a 10' },
      { value: 'Menos de 5 funcionários', label: 'Menos de 5' },
    ],
    showIf: hasCompany,
  },
  {
    id: 'n_faturamento', block: 'negocios', type: 'single', title: 'Faturamento',
    prompt: 'E o faturamento anual, mais ou menos?',
    options: [
      { value: 'Acima de R$ 5 milhões/ano', label: 'Acima de R$ 5 milhões' },
      { value: 'Entre R$ 2 e 5 milhões/ano', label: 'De R$ 2 a 5 milhões' },
      { value: 'Entre R$ 1 e 2 milhões/ano', label: 'De R$ 1 a 2 milhões' },
      { value: 'Menos de R$ 1 milhão/ano', label: 'Menos de R$ 1 milhão' },
    ],
    showIf: hasCompany,
  },
  {
    id: 'n_tratado', block: 'negocios', type: 'single', title: 'Cidadania de tratado',
    prompt: 'Você tem cidadania de algum país com tratado E-2? Por exemplo: Itália, Portugal, Espanha ou Japão.',
    options: SIM_NAO(),
  },
  {
    id: 'n_investimento', block: 'negocios', type: 'single', title: 'Investimento',
    prompt: 'Quanto você pretende investir num negócio nos EUA?',
    options: [
      { value: 'Acima de US$ 100 mil', label: 'Acima de US$ 100 mil' },
      { value: 'Entre US$ 51k e US$ 100k', label: 'De US$ 51 mil a 100 mil' },
      { value: 'Entre US$ 26k e US$ 50k', label: 'De US$ 26 mil a 50 mil' },
      { value: 'Menos de US$ 25k', label: 'Até US$ 25 mil' },
      { value: 'Sem previsão de investimento', label: 'Ainda não tenho previsão' },
    ],
    showIf: hasTreaty,
  },

  // ── Bloco 5 · Vínculos ──────────────────────────────────────────
  {
    id: 'v_familia', block: 'vinculos', type: 'single', title: 'Família nos EUA',
    prompt: 'Você tem cônjuge, pai, mãe ou filho(a) maior de 21 anos com cidadania americana? Ou cônjuge, pai ou mãe com green card?',
    options: SIM_NAO(),
  },
  {
    id: 'v_oferta', block: 'vinculos', type: 'single', title: 'Oferta de emprego',
    prompt: 'Tem oferta de emprego de uma empresa americana para um cargo que exige graduação?',
    options: SIM_NAO(),
  },
  {
    id: 'v_fundos', block: 'vinculos', type: 'single', title: 'Fundos para o processo',
    prompt: 'Última: você tem recursos disponíveis para investir no processo imigratório?',
    options: [
      { value: 'Sim, tenho os fundos', label: 'Sim, tenho os recursos' },
      { value: 'Sim, mas prefiro parcelar', label: 'Sim, mas prefiro parcelar' },
      { value: 'Talvez, preciso entender melhor', label: 'Talvez, preciso entender melhor' },
      { value: 'Não tenho disponibilidade', label: 'Não no momento' },
    ],
  },
];

// O que fazer para fortalecer cada critério ("Seu próximo nível" do diagnóstico).
// RASCUNHO: passa por revisão jurídica da LIV antes de ir ao ar.
export const ACTIONS = {
  t_premios: 'Inscreva o seu trabalho em prêmios do setor e guarde o comprovante de cada reconhecimento.',
  t_assoc: 'Procure uma associação da sua área que exija destaque para entrar.',
  t_midia: 'Matérias e entrevistas sobre o seu trabalho contam. Comece pelos veículos do seu setor.',
  t_avaliador: 'Aceite convites para bancas, júris ou revisão de artigos e peça a declaração de cada um.',
  t_contrib: 'Documente o impacto do que você criou: quem usa, quem cita e que resultado trouxe.',
  t_lideranca: 'Registre os cargos de liderança com cartas da organização descrevendo o seu papel.',
  t_salario: 'Junte comprovantes de remuneração e uma pesquisa salarial da sua área para comparar.',
  t_artigos: 'Publique artigos em revistas ou veículos reconhecidos da sua área.',
  t_artes: 'Reúna números de bilheteria, vendas, streams ou contratos.',
  t_exposicoes: 'Inscreva o seu trabalho em mostras e festivais de destaque.',
  c_cartas: 'Peça cartas a pessoas reconhecidas na sua área que conheçam o seu trabalho.',
  c_pesquisa: 'Participe de um projeto de pesquisa e guarde a comprovação da sua participação.',
  c_palestras: 'Dê palestras ou ajude a organizar eventos da sua área e guarde os convites.',
  c_cursos: 'Faça cursos e treinamentos na sua área e guarde os certificados.',
  c_licenca: 'Tire o registro no conselho da sua profissão ou uma certificação reconhecida.',
};

// Placeholders interpolados (e escapados) por text.js: {nome}, {visto}, {n}.
export const MESSAGES = {
  intro: [
    'Oi! Eu sou o Lucas, do RumoEUA. 👋',
    'Em 5 minutos nosso sistema vai cruzar seu perfil com os critérios de 7 vistos americanos, de trabalho, talento, negócios e família.',
    'Enquanto você responde, o seu relatório vai se montando. Responda com sinceridade, assim o resultado fica mais útil.',
  ],
  after: {
    nome: ['Prazer, {tratamento}! <span data-onboarding></span>'],
    profissao: [],
    t_premios: ['Esses critérios de reconhecimento valem para EB-1A, O-1 e também para o NIW. Vamos um por um.'],
    n_empresa: [],
    v_fundos: [],
  },
  // Versão para quem já abriu o relatório antes: não precisa apontar para ele.
  afterIfReportSeen: {
    nome: ['Prazer, {tratamento}!'],
  },
  blockDone: {
    perfil: 'Perfil montado. Agora vamos ao seu reconhecimento profissional.',
    reconhecimento: 'Critérios de talento mapeados. Agora, a sua carreira.',
    carreira: 'Carreira registrada. Vamos falar de negócios e investimento.',
    negocios: 'Falta só um bloco, sobre vínculos e recursos.',
    vinculos: 'Tudo respondido!',
  },
  dynamic: {
    firstBadge: 'Primeira conquista desbloqueada! 🏅 Ela fica guardada no seu relatório, que é liberado no fim.',
    fiveBadges: 'Já são {n} conquistas, {nome}. O seu perfil está ganhando corpo.',
    halfway: 'Metade do caminho! Falta pouco.',
    strongVisa: 'Olha só: um dos vistos já passou de 70 pontos. Você descobre qual no fim.',
    leader: 'O seu relatório está tomando forma. O visto que lidera aparece no fim da conversa.',
  },
  // Fim das perguntas: botão para ver o resultado e etapa de análise.
  readyForResult: 'Pronto, {nome}! Já tenho tudo o que preciso.',
  resultCta: 'Ver meu resultado',
  analysis: [
    'Cruzando as suas respostas com os 7 vistos…',
    'Calculando a nota de cada visto…',
    'Escolhendo o seu caminho…',
  ],
  beforeLead: [
    'O seu caminho já apareceu no relatório. 🎉',
    'Para liberar o relatório completo, com a nota dos 7 vistos, as suas conquistas e o diagnóstico, me diz onde te encontro:',
  ],
  afterLead: [
    'Recebi, {nome}! O seu relatório completo foi liberado.',
    'Dependendo do seu resultado, um dos nossos parceiros especialistas da LIV Immigration Law poderá te chamar no WhatsApp que você deixou. Lembrando: isto é uma triagem inicial, não um parecer jurídico.',
  ],
  leadQueued: 'Não consegui enviar o seu contato agora, mas liberei o relatório mesmo assim. Vou tentar enviar de novo sozinho.',
  finalOptions: {
    diagnosis: 'Ver meu relatório completo',
    specialist: 'Iniciar meu processo com a LIV',
    instagram: 'Seguir o Rumo EUA no Instagram',
  },
  afterDiagnosis: 'Pronto, abri o seu relatório completo.',
  afterSpecialist: 'Abri o WhatsApp em outra aba. Se não abriu, <a href="{link}" target="_blank" rel="noopener">toque aqui</a>.',
  afterInstagram: 'Abri o Instagram do Rumo EUA em outra aba. Lá tem conteúdo todo dia para você construir o seu caminho. Se não abriu, <a href="{link}" target="_blank" rel="noopener">toque aqui</a>.',
};
