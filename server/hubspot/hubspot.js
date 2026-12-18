// Copiado do VisaMatch (backend/src/services/hubspot.js) em 18/12/2026, sem mudar a lógica:
// só CommonJS para ES modules; fetch nativo do Node no lugar de node-fetch; upload de arquivo com FormData nativo. Ao corrigir algo aqui, conferir se vale lá também.
import { ordenaEmpregos } from './empregos.js';
import { corrigeEmail, ehErroDeEmail } from './emailDominio.js';

// Normaliza para comparação: minúsculas e sem acentos. Evita que uma
// diferença de caixa/acento derrube o campo silenciosamente (era o caso de
// 'Sem Formação Superior' vs a checagem por 'Sem formação').
function norm(v) {
  return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// → first_immigration_path ([LIV] Declared Immigration Path).
// Recebe o caminho MAIS ESPECÍFICO que a pessoa declarou: `perfilProfissional`
// (2º nível) quando existe, senão `caminhoPrincipal` (1º nível).
// Antes esta função recebia só o 1º nível, cujos valores ('Através do meu
// perfil profissional', 'Não tenho certeza') não casavam com nenhuma regra —
// então TODO lead de work visa era gravado como 'None of the above'.
function mapCaminho(v) {
  const s = norm(v);
  if (!s) return '';
  // 2º nível (perfilProfissional)
  if (s.includes('abertura de uma empresa')) return 'Investor Visa';
  if (s.includes('alguma empresa nos eua') || s.includes('empresa que atua')) return 'Work Visa';
  if (s.includes('profissao') || s.includes('formacao academica')) return 'Green Card EB';
  // 1º nível (caminhoPrincipal)
  if (s.includes('familiares')) return 'Green Card Family-Based';
  if (s.includes('investimento')) return 'Investor Visa';
  return 'None of the above';
}

function mapGrau(v) {
  const s = norm(v);
  if (!s) return '';
  // Valores EXATOS das opções do select nonimmigrant_visas__level_of_education
  if (s.includes('doutorado')) return 'PhD / Doutorado';
  if (s.includes('mestrado')) return 'Master’s degree / Mestrado';
  if (s.includes('bacharelado') || s.includes('licenciatura')) return 'Bachelor’s degree / Graduação';
  if (s.includes('tecnologo')) return "Associate's Degree / Tecnólogo";
  if (s.includes('incompleto')) return 'Outros';
  if (s.includes('nao tenho') || s.includes('sem formacao') || s.includes('ensino medio')) return 'No degree / Não tenho graduação';
  return '';
}

// ── Bloco EMPRESA / INVESTIMENTO (caminhos E-2 / L-1 / O-1) ──
// Estes campos existiam no VisaMatch mas NÃO tinham mapeamento nenhum aqui,
// então nunca chegavam ao HubSpot. As opções de destino foram conferidas
// contra as enumerações reais das propriedades.

// numFunc → nonimmigrant__quantos_funcionarios_formais_tem_a_empresa_
// Opções no HubSpot: 'Menos que 5' / 'Entre 5 e 10' / 'Entre 11 a 20' / 'Mais do que 21'
function mapNumFunc(v) {
  const s = norm(v);
  if (!s) return '';
  if (s.includes('menos de 5')) return 'Menos que 5 funcionários';
  if (s.includes('5 e 10')) return 'Entre 5 e 10 funcionários';
  if (s.includes('11 e 50')) return 'Entre 11 a 20 funcionários';  // faixa do chat é mais larga
  if (s.includes('mais de 50')) return 'Mais do que 21 funcionários';
  return '';
}

// faturamento → nonimmigrant_visas__qual_a_faixa_de_faturamento_anual_da_empresa__l_1
// As 4 faixas do chat correspondem 1:1 às 4 opções do HubSpot.
function mapFaturamento(v) {
  const s = norm(v);
  if (!s) return '';
  if (s.includes('menos de r$ 1') || s.includes('menos de 1')) return 'Menos que 1 milhão de reais/ano';
  if (s.includes('1 e 2')) return 'Entre 1 milhão e 2 milhões de reais/ano';
  if (s.includes('2 e 5')) return 'Entre 2 e 5 milhões de reais/ano';
  if (s.includes('acima de r$ 5') || s.includes('acima de 5')) return 'Acima de 5 milhões de reais/ano';
  return '';
}

// posicao → nonimmigrant__qual_a_sua_posicao_atual_na_empresa_
// As 4 opções do chat são idênticas às do HubSpot; valida antes de enviar
// para nunca mandar uma opção inexistente (seria descartada em silêncio).
const POSICOES_HS = ['Fundador / Empreendedor', 'Sócio / Acionista', 'Executivo / Gerente', 'Funcionário com Conhecimento Especializado'];
function mapPosicao(v) {
  return POSICOES_HS.includes(v) ? v : '';
}

// avaliacaoComplementarE2 → nonimmigrant__gostaria_de_continuar_preenchendo_
// Opções no HubSpot (com ponto final): 'Sim, quero uma avaliação completa.' /
// 'Não, quero encerrar por aqui.'
function mapGateComplementar(v) {
  const s = norm(v);
  if (!s) return '';
  return s.startsWith('sim') ? 'Sim, quero uma avaliação completa.' : 'Não, quero encerrar por aqui.';
}

// l1Contexto → l1__new_office_transfer_ (Yes/No)
// 'expansao' = abrir nova operação nos EUA; 'transferencia' = mover-se dentro
// de uma estrutura que já existe.
function mapL1Contexto(v) {
  if (v === 'expansao') return 'Yes';
  if (v === 'transferencia') return 'No';
  return '';
}

function mapTempoExp(v) {
  if (!v) return '';
  // Exact frontend options: 'Menos de 3 anos (recém-formado)', 'Entre 3 e 5 anos', 'Entre 5 e 10 anos', 'Mais de 10 anos'
  if (v.includes('recém-formado') || v.includes('3 e 5') || v.includes('Menos de 3')) return 'Menos de 5 anos';
  if (v.includes('5 e 10') || v.includes('Mais de 10')) return 'Entre 5 e 15 anos';
  return '';
}

function mapPrazoGC(v) {
  if (!v) return '';
  // Exact frontend options: 'Estou disposto a aguardar o tempo necessário', 'Mais de 2 anos — mas quero planejar', 'Preciso estar nos EUA em menos de 2 anos'
  if (v.includes('aguardar o tempo') || v.includes('necessário')) return 'I can wait as long as necessary';
  if (v.includes('Mais de 2 anos')) return 'More than 2 years';
  if (v.includes('menos de 2 anos') || v.includes('Preciso estar')) return '6 months to 2 years';
  return '';
}

function mapFundos(v) {
  if (!v) return '';
  // Exact frontend options: 'Sim, tenho os fundos', 'Sim, mas prefiro parcelar', 'Talvez, preciso entender melhor', 'Não tenho disponibilidade'
  if (v.includes('tenho os fundos')) return 'Yes, I have the funds';
  if (v.includes('parcelar')) return 'Yes, but I need it to be in installments';
  if (v.includes('preciso entender') || v.includes('Talvez')) return 'Maybe, I need to understand it better.';
  if (v.includes('Não tenho disponibilidade') || v.includes('disponibilidade')) return 'No, I do not have the funds';
  return '';
}

// investimento → [LIV] Investment Range (USD)
// Propriedade PARALELA à e2_investment_range: a bracketed [LIV] é alimentada
// pelos formulários do HubSpot e é a que o time consulta nos relatórios; a
// e2_investment_range só recebia do VisaMatch. Resultado: lead do VisaMatch não
// aparecia nas visões montadas sobre a [LIV]. Agora gravamos nas DUAS, porque
// relatórios existentes podem depender de qualquer uma.
// As opções batem 1:1 — só o texto difere (a do HubSpot é em português, com ponto final).
function mapInvestimentoLiv(v) {
  const s = norm(v);
  if (!s) return '';
  if (s.includes('menos de us$ 25k') || s.includes('menos de us 25k')) return 'Menos do que 25 mil dólares.';
  if (s.includes('26k') && s.includes('50k'))   return 'De 26 a 50 mil dólares.';
  if (s.includes('51k') && s.includes('100k'))  return 'De 51 a 100 mil dólares.';
  if (s.includes('acima de us$ 100') || s.includes('acima de us 100')) return 'Acima de 100 mil dólares.';
  if (s.includes('sem previsao'))               return 'Não há previsão no momento ou não se aplica ao meu caso.';
  return '';
}

// tipoNegocioSetor → [E-2] Business Type
// Propriedade de SETOR. Não confundir com e2_business_stage, que recebe a
// prontidão ("já tenho negócio definido" / "estou pesquisando"). São perguntas
// diferentes: uma diz ONDE vai atuar, a outra QUÃO definido está o plano.
function mapSetorNegocio(v) {
  const s = norm(v);
  if (!s) return '';
  if (s.includes('franquia'))                      return 'U.S. Franchise';
  if (s.includes('restaurante') || s.includes('alimenta')) return 'Restaurants / Food Service';
  if (s.includes('servico') || s.includes('consultoria'))  return 'Services / Consulting';
  if (s.includes('varejo') || s.includes('commerce'))      return 'Retail / E-commerce';
  if (s.includes('imovei') || s.includes('imovel'))        return 'Real Estate';
  if (s.includes('avaliando'))                     return 'Not Sure';
  return '';
}

// ── TRILHA FAMILY BASED ──────────────────────────────────────────────────────
// Esta trilha coletava 5 respostas e NENHUMA tinha destino no HubSpot: quem
// entrava por "familiares" respondia e a informação morria no profile. As
// propriedades já existiam no CRM (conjunto [FB]) — só faltava o mapeamento.
// Usa norm() por causa dos acentos das opções do chat.

// familyTipo → family_based_path
function mapFamilyTipo(v) {
  const s = norm(v);
  if (!s) return '';
  if (s.includes('casamento com cidad'))            return 'Marriage to US Citizen';
  if (s.includes('filho') && s.includes('maior'))   return 'Child of US Citizen (>21)';
  if (s.includes('pai ou mae'))                     return 'Parent of US Citizen (<21 & single)';
  if (s.includes('f2a') || s.includes('residente permanente')) return 'Marriage or Child (<21) of Green Card Holder';
  if (s.includes('nenhum'))                         return 'None of these';
  return '';
}

// statusAplicante → fb__applicant_s_status__citizen_lpr_
// Atenção ao valor: a opção do HubSpot é 'U.S Citizen' (sem ponto após o S).
function mapStatusAplicante(v) {
  const s = norm(v);
  if (!s) return '';
  if (s.includes('cidadao')) return 'U.S Citizen';
  if (s.includes('green card') || s.includes('residente permanente')) return 'Green Card Holder (LPR)';
  return '';
}

// statusBeneficiario → fb__beneficiary_s_current_immigration_status
function mapStatusBeneficiario(v) {
  const s = norm(v);
  if (!s) return '';
  if (s.includes('nao esta presente'))  return 'Not currently present in the U.S';
  if (s.includes('nao-imigratorio') || s.includes('nao imigratorio')) return 'Nonimmigrant visa';
  if (s.includes('sem status'))         return 'No status';
  return '';
}

// familyAviso → family_based_wait
function mapFamilyAviso(v) {
  const s = norm(v);
  if (!s) return '';
  if (s.startsWith('sim')) return 'I am aware and wish to proceed';
  return 'I would like to explore other options';
}

function mapLocalMora(v) {
  if (!v) return '';
  // Opções EXATAS do checkbox nonimmigrant__onde_voce_mora_atualmente_:
  // value "true"=Brasil, "false"=Estados Unidos, "Outro"=outro país.
  if (v.includes('Brasil')) return 'true';
  if (v.includes('Estados Unidos') || v.includes('EUA')) return 'false';
  return 'Outro';
}

// when_do_you_plan_to_start... (checkbox): Immediately / In the next 6 months /
// In the next 12 months / Not sure yet. As opções do chat são por semestre,
// então o encaixe é aproximado (2+ anos cai em "Not sure yet").
function mapPrazoMudanca(v) {
  if (!v) return '';
  if (/n[ãa]o sei/i.test(v)) return 'Not sure yet';
  const ano = new Date().getFullYear();
  if (v.includes(String(ano)))     return 'In the next 6 months';   // "ainda este ano"
  if (v.includes(String(ano + 1))) return 'In the next 12 months';  // próximo ano
  return 'Not sure yet';                                            // 2+ anos: sem bucket exato
}

function mapRenda(v) {
  if (!v) return '';
  // Exact frontend options: 'Até R$ 5.000', 'R$ 5.001 a R$ 10.000', 'R$ 10.001 a R$ 20.000', 'R$ 20.001 a R$ 50.000', 'Acima de R$ 50.000'
  // NOTE: check 'Acima' BEFORE '50.000' to avoid 'Acima de R$ 50.000' matching the wrong bucket
  if (v.includes('Acima') || v.includes('acima')) return 'More than 50k';
  if (v.includes('Até') || (v.includes('5.000') && !v.includes('50.000'))) return 'Less than 5k';
  if (v.includes('10.000') && !v.includes('50.000')) return 'Between 5k and 10k';
  if (v.includes('20.000')) return 'Between 10k and 20k';
  if (v.includes('50.000')) return 'Between 20k and 50k';
  return '';
}

function mapSimNao(v) {
  if (!v) return '';
  return v === 'Sim' ? 'Yes' : 'No';
}

// → e2_second_citizenship_passport ([E-2] Second Citizenship Passport).
// A propriedade aceita SÓ 'Yes' e 'No'; qualquer outro valor o HubSpot descarta
// em silêncio (ver a armadilha em CLAUDE.md).
//
// O nome dela fala de SEGUNDA cidadania e a pergunta do chat fala do passaporte do
// país com tratado — são a mesma coisa na prática: o Brasil não tem tratado com os
// EUA, então quem tem passaporte de país com tratado o tem como segunda cidadania.
//
// 'Ainda não, está em processo' vira 'No'. Não há perda: a pergunta só oferece duas
// respostas, e o "não" dela significa exatamente "em processo".
function mapPassaporteE2(v) {
  const s = norm(v);
  if (!s) return '';
  if (s.startsWith('sim')) return 'Yes';
  if (s.startsWith('ainda nao') || s.startsWith('nao')) return 'No';
  return '';
}

// ── PADRONIZAÇÃO DE VALORES ──────────────────────────────────────────────────
// As propriedades `phone` e `date_of_birth` são texto livre no HubSpot, então
// aceitam qualquer coisa — e era isso que estava acontecendo. Auditoria de 9
// contatos encontrou telefone em TRÊS formatos e data de nascimento em DOIS.
// Normalizamos na saída, num lugar só, para o CRM ficar consistente sem depender
// de como o dado foi coletado (widget do chat, conta salva, análise antiga).

// Telefone → E.164: "+" seguido apenas de dígitos. Padrão internacional, sem
// ambiguidade, e é o formato que discador e link de WhatsApp esperam.
// O DDI escolhido pela pessoa é PRESERVADO — só a formatação é limpa.
// Exemplos: "+55 (81) 99479-5991" → "+5581994795991"
//           "+5518996351065"      → "+5518996351065"  (já estava ok)
function normalizaTelefone(v) {
  const bruto = String(v || '').trim();
  if (!bruto) return '';
  const digitos = bruto.replace(/\D/g, '');
  if (!digitos) return '';
  // Número brasileiro sem o DDI: 10 ou 11 dígitos (DDD + número). Completa o 55
  // para não gravar um telefone que ninguém consegue discar de fora do país.
  if (!bruto.startsWith('+') && (digitos.length === 10 || digitos.length === 11)) {
    return '+55' + digitos;
  }
  return '+' + digitos;
}

// Data de nascimento → DD/MM/YYYY, que é o formato coletado no chat e o da
// maioria dos registros. Converte o formato ISO que aparecia em alguns.
// Exemplos: "1991-06-11" → "11/06/1991"   "02/04/1985" → inalterado
function normalizaDataNasc(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) return `${br[1].padStart(2, '0')}/${br[2].padStart(2, '0')}/${br[3]}`;
  return s;   // formato desconhecido: não inventa, devolve como veio
}

// Como mapSimNao, mas para opções cujo texto é mais longo que "Sim"/"Não"
// (ex: "Sim, tenho interesse" / "Não, não é o meu caso").
function mapSimNaoPrefixo(v) {
  const s = norm(v);
  if (!s) return '';
  return s.startsWith('sim') ? 'Yes' : 'No';
}

function mapSimNaoBool(v) {
  if (!v) return '';
  return v === 'Sim' ? 'true' : 'false';
}

// Datas são propriedades de texto no HubSpot → envia a string como está.
// "atual"/"current" (emprego em andamento) → sem data de saída.
function mapData(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (/atual|current|presente|em andamento/i.test(s)) return '';
  return s;
}

// Data de saída da empresa: se o emprego é o atual ("atual"), envia "Present"
// em vez de deixar o campo vazio no HubSpot.
function mapLeaveDate(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (/atual|current|presente|em andamento/i.test(s)) return 'Present';
  return s;
}

function mapDependentes(v) {
  if (!v) return '';
  if (v === 'Sim') return 'Yes';
  if (v === 'Não se aplica') return 'Not Applicable';
  return 'No';
}

function mapHistoricoEUA(v) {
  if (!v) return '';
  // Exact frontend options: 'Sim, legalmente', 'Sim, mas fiquei fora de status...', 'Sim, entrei sem inspeção...', 'Não, nunca estive nos EUA'
  if (v.includes('legalmente')) return 'Yes, legally';
  if (v.includes('fora de status')) return 'Yes, out of status';
  if (v.includes('sem inspeção')) return 'Yes, no inspection';
  if (v.includes('nunca') || v.includes('Não,')) return 'Never';
  return '';
}

// Código interno estável da relação formação × atuação. O chat grava
// `areaAtuacaoFormacaoCod`; o texto só é lido para análises antigas, gravadas
// antes de existir código.
// ATENÇÃO à ordem: 'correlacionada' precisa ser testado ANTES de 'diferente',
// porque o texto da opção correlated contém as duas palavras.
function codAreaFormacao(p) {
  if (p.areaAtuacaoFormacaoCod) return p.areaAtuacaoFormacaoCod;
  const s = norm(p.areaAtuacaoFormacao);
  if (!s) return '';
  if (s.includes('correlacionada')) return 'correlated';
  if (s.startsWith('parcial')) return 'partial';
  if (s.startsWith('sim')) return 'direct';
  if (s.startsWith('nao') || s.includes('diferente')) return 'different';
  return '';
}

// A propriedade professional_area_matches_degree é enumeração e aceita
// 'Yes' | 'No' | 'Partial' | 'Correlated' (confirmado na API do HubSpot em
// 2026-08-12, quando a quarta opção foi criada). Valor fora dessa lista seria
// DESCARTADO em silêncio, então esta função só pode devolver um dos quatro.
function mapAreaFormacao(p) {
  const cod = codAreaFormacao(p);
  if (cod === 'direct')     return 'Yes';
  if (cod === 'different')  return 'No';
  if (cod === 'partial')    return 'Partial';
  if (cod === 'correlated') return 'Correlated';
  return '';
}

// (removido em 2026-09-14) `mapScoreThreshold()` devolvia High/Medium/Low para os campos
// "Level" do HubSpot (`eb_2_niw_score_threshold` e irmãos). Nunca foi ligada ao `props`, e
// não funcionaria: essas propriedades são `readOnlyValue: true` — quem as grava é o motor
// de scoring do próprio HubSpot. Hoje mandamos o número cru em `visamatch_score`.

function mapHabCriteria(p) {
  const criMap = {
    hab_diploma: 'You have an official academic record showing that you have a diploma, certificate, or similar award from a college, university, school, or other educational institution related to your area of exceptional ability.',
    hab_10anos: 'You can provide letters documenting at least 10 years of full-time experience in your occupation.',
    hab_licenca: 'You have a license to practice your profession or a certification for your profession or occupation.',
    hab_salario: 'You have evidence that you have received a salary or other remuneration for services that demonstrate your exceptional ability.',
    hab_associacao: 'You have membership in professional associations.',
    hab_reconhecimento: 'You have received recognition for your achievements and significant contributions to your industry or field by your peers, governmental entities, professional or business organizations.',
  };
  return Object.entries(criMap)
    .filter(([k]) => p[k])
    .map(([, v]) => v)
    .join(';');
}

// Status do funil aceitos (fonte única). Nunca enviar vazio/nulo/ausente.
const RESPONSE_TYPES = ['staged', 'completed'];
// O VisaFit grava o status na propriedade PRÓPRIA dele (criada em 18/12/2026, a única que não
// vem do VisaMatch): é o gatilho que separa os workflows dos dois. Nunca escreve a do VisaMatch.
export const RESPONSE_PROP = 'visafit_response_type';

// Junta as duas respostas livres sobre experiência fora das três empresas.
// Rotuladas quando vêm as duas, para quem lê no CRM saber de qual pergunta é cada.
function experienciasAdicionais(p) {
  const adic = String((p && p.expAdicionais) || '').trim();
  const nao  = String((p && p.expNaoListada) || '').trim();
  if (adic && nao) return `${adic}\n\nNa conferência de datas: ${nao}`;
  return adic || nao;
}

function buildHubSpotProperties(nome, email, phone, visto, score, profile, utm, responseType) {
  // Interrompe o envio quando o status não é determinável — não usa fallback vazio
  // nem default 'completed'. O chamador deve registrar o erro e reprocessar.
  if (!RESPONSE_TYPES.includes(responseType)) {
    throw new Error(`visafit_response_type inválido: "${responseType}" (esperado: staged | completed)`);
  }
  const p = profile || {};
  // Histórico ordenado do mais recente para o mais antigo. Sempre 3 posições, para
  // o mapeamento abaixo não precisar checar existência a cada campo.
  const _emp = ordenaEmpregos(p);
  const emp = [_emp[0] || {}, _emp[1] || {}, _emp[2] || {}];
  const nameParts = (nome || '').trim().split(' ');
  const firstname = nameParts[0] || '';
  const lastname = nameParts.slice(1).join(' ') || '';

  // Score do VisaMatch para o CRM (propriedade `visamatch_score`, numérica, -100 a 100).
  //
  // POR QUE ISSO EXISTE: a automação que cria o objeto Lead no HubSpot decidia pelos campos
  // "Level" (`eb_2_niw_score_threshold` e irmãos), que são calculados pelo motor de scoring
  // do PRÓPRIO HubSpot, com pesos diferentes dos nossos. As duas réguas discordam nos dois
  // sentidos: em 2026-09-14, numa amostra de 26 conclusões, 2 de 18 com score >= 40 não
  // geraram Lead (Bruno Will, 72 pts, e Marcos Fábio, 57 pts — ambos com Level Low) e 1 com
  // 10 pts gerou. Com o score aqui, o workflow passa a poder decidir pela nossa régua.
  //
  // NÃO tente gravar os campos "Level": eles são `readOnlyValue: true` na API do HubSpot.
  // Existia aqui um `mapScoreThreshold()` devolvendo High/Medium/Low e as variáveis
  // niwScore/eb1Score/e2Score separando o score por visto — código nunca ligado ao `props`,
  // e que não funcionaria mesmo se fosse, porque o HubSpot recusa escrita nessas
  // propriedades. Removido para não induzir a próxima pessoa a "consertar" ligando.
  //
  // `undefined` (não `null`) quando não há score: o filtro no fim desta função remove só
  // `undefined` e `''`. Um `null` passaria e APAGARIA o valor no CRM — e o parcial
  // (`sincronizaParcial`) chama esta função justamente com score nulo, então todo lead que
  // voltasse a salvar parcial depois de concluir perderia o score.
  // CUIDADO: `Number(null)` é 0, e `Number('')` também. Converter direto faria todo PARCIAL
  // (que chega com score null) gravar `visamatch_score = 0` — zerando no CRM o score de
  // quem já tinha concluído, e ainda derrubando a pessoa para "Em Desenvolvimento" na
  // régua do workflow. Por isso o vazio é descartado ANTES da conversão.
  const scoreVazio = score === null || score === undefined || score === '';
  const scoreNum = scoreVazio ? NaN : Number(score);
  const visamatchScore = Number.isFinite(scoreNum) ? scoreNum : undefined;

  const props = {
    email,
    firstname,
    lastname,
    phone: normalizaTelefone(phone),
    visamatch_age: p.idade ? Number(p.idade) : undefined,
    visamatch_score: visamatchScore,

    // Usa o caminho MAIS ESPECÍFICO: perfilProfissional é a resposta de 2º
    // nível (profissão / empresa nos EUA / abertura de empresa) e é a que
    // distingue Work Visa de Investor Visa. caminhoPrincipal é o fallback.
    first_immigration_path: mapCaminho(p.perfilProfissional) || mapCaminho(p.caminhoPrincipal),

    nonimmigrant_visas__level_of_education: mapGrau(p.grauFormacao || p.grauFormacaoDiag),
    nonimmigrant__ha_quanto_tempo_voce_atua_na_sua_area_de_formacao_: mapTempoExp(p.tempoExp),

    nonimmigrant__onde_voce_mora_atualmente_: mapLocalMora(p.localMora),
    monthly_income: mapRenda(p.renda),

    // has_applied_for_us_visa foi DESLIGADO: a pergunta "já solicitou visto?"
    // (pi_hist_1) saiu do fluxo por decisão de produto, então não há mais o que
    // enviar. Reativar é uma linha, caso a pergunta volte:
    //   has_applied_for_us_visa: mapSimNao(p.solicitouVisto),
    nonimmigrant__voce_ja_teve_algum_visto_negado_: p.vistoNegado || '',
    us_presence_history: mapHistoricoEUA(p.historicoPermanenciaEUA),

    gc_eb_timing: mapPrazoGC(p.prazoGC),
    available_funds_for_green_card_: mapFundos(p.fundos),

    professional_area_matches_degree: mapAreaFormacao(p),

    have_you_led_impactful_projects_: mapSimNaoBool(p.temProjetos),
    additional_information_about_impactful_projects: p.projetosDesc || '',

    has_rec_letters_from_relevant_people_in_the_industry_: mapSimNaoBool(p.niw_cartas),
    has_certificates_for_giving_lectures_or_organizing_events_in_their_field_: mapSimNaoBool(p.niw_palestras),
    has_proof_of_participation_on_thesis_defense_panels_for_undergraduate__master_s__or_doctoral_progra: mapSimNaoBool(p.niw_bancas),
    has_proof_of_being_a_source_for_news_reports_: mapSimNaoBool(p.niw_reportagens),
    has_authored_articles_published_in_general_media_or_scientific_journals_: mapSimNaoBool(p.niw_artigos),
    has_participated_in_research_projects_in_their_field_: mapSimNaoBool(p.niw_pesquisa),
    has_any_proof_of_awards_and_recognitions_received_for_their_work_: mapSimNaoBool(p.niw_premios),
    has_certificates_from_courses_and_other_training_in_their_field_: mapSimNaoBool(p.niw_cursos),
    has_a_license_from_a_professional_council_or_certification_from_certifying_organizations_to_work_in: mapSimNaoBool(p.niw_licencas),
    which_criteria_do_they_think_they_meet_: mapHabCriteria(p),

    nonimmigrant__evidencia_do_seu_desempenho_de_um_papel_importante_ou_critico_em_organizacoes_distint: p.eb1_lideranca || p.o1_lideranca || '',
    comprovante_de_recebimento_de_salario: p.eb1_salario || p.o1_salario || '',
    nonimmigrant__premios_ou_reconhecimentos_de_destaque: p.eb1_premios || p.o1_premios || '',
    nonimmigrant__participacao_em_associacoes_que_exigem_realizacoes_extraordinarias: p.eb1_assoc || p.o1_assoc || '',
    nonimmigrant__provas_de_que_voce_foi_solicitado_para_avaliar_o_trabalho_de_outras_pessoas: p.eb1_avaliador || p.o1_avaliador || '',


    // Data de nascimento (idade já vai em visamatch_age)
    date_of_birth: normalizaDataNasc(p.dataNasc),

    // Cidadania de país com tratado. A chave real gravada pelo chat é
    // `tratado` (ou `tratadoDiag` no fluxo de diagnóstico) — antes lia-se
    // `tratadoCidadania`, que não existe no profile, então nunca era enviado.
    liv__e_2_treaty_country_citizenship_: mapSimNao(p.tratado || p.tratadoDiag || p.tratadoCidadania),
    nonimmigrant__voce_possui_cidadania: (p.tratado || p.tratadoDiag || '') === 'Sim' ? 'Sim'
                                       : (p.tratado || p.tratadoDiag) ? 'Não' : '',
    // Passaporte do país com tratado já emitido. Cidadania e documento são
    // estágios diferentes, e o pedido de E-2 só abre com o passaporte em mãos.
    e2_second_citizenship_passport: mapPassaporteE2(p.passaporteElegivel),

    // ── Bloco EMPRESA / INVESTIMENTO (E-2 / L-1 / O-1) ──
    // Respostas que o chat já coletava e que não tinham destino nenhum aqui.
    nonimmigrant__quantos_funcionarios_formais_tem_a_empresa_: mapNumFunc(p.numFunc),
    nonimmigrant_visas__qual_a_faixa_de_faturamento_anual_da_empresa__l_1: mapFaturamento(p.faturamento),
    nonimmigrant__qual_a_sua_posicao_atual_na_empresa_: mapPosicao(p.posicao),
    l1__new_office_transfer_: mapL1Contexto(p.l1Contexto),
    // Requisito de 1 ano contínuo na empresa fora dos EUA (desde 2026-12-09).
    // DUAS propriedades para a mesma pergunta, com opções diferentes: a [L-1]
    // (do Formulário Smart) aceita 'true'/'false'; a [LIV] aceita 'Yes'/'No'.
    // Decisão do Lucas: popular as duas.
    l1_1_year_continuous_employment_abroad_last_3_years: mapSimNaoBool(p.l1UmAno),
    liv__worked_abroad_for_1_year_in_past_3_years_: mapSimNao(p.l1UmAno),
    // Propriedades de texto livre no HubSpot: envia a resposta literal, sem
    // encaixar em faixas que não correspondem às do chat (evita perda).
    e2_investment_range: p.investimento || '',
    e2_business_stage:   p.tipoNegocio  || '',   // prontidão
    e_2__business_type:  mapSetorNegocio(p.tipoNegocioSetor),  // setor
    // Gate cruzado pós EB-1A: perfil empresarial e intenção de investir.
    liv__own_a_business_: mapSimNao(p.ehEmpresario),
    liv__interested_in_opening_expanding_a_business_: mapSimNaoPrefixo(p.interesseInvestir),
    // Mesma resposta, na propriedade que o time efetivamente consulta.
    nonimmigrant__o_nivel_de_investimento_que_voce_pretende_fazer_nos_eua: mapInvestimentoLiv(p.investimento),

    // ── Trilha Family Based ──
    // Antes: as 5 respostas desta trilha não tinham destino nenhum.
    family_based_path:                             mapFamilyTipo(p.familyTipo),
    fb__beneficiary_s_full_name:                   p.nomeBeneficiario || '',
    fb_applicants_full_name:                       p.nomeAplicante || '',
    fb__applicant_s_status__citizen_lpr_:          mapStatusAplicante(p.statusAplicante),
    fb__beneficiary_s_current_immigration_status:  mapStatusBeneficiario(p.statusBeneficiario),
    family_based_wait:                             mapFamilyAviso(p.familyAviso),

    // Gate de avaliação complementar (quem já respondeu E-2 e aceitou seguir
    // para L-1/O-1). Texto livre + a versão enumerada, que é filtrável.
    nonimmigrant__want_to_follow_other_visas: p.avaliacaoComplementarE2 || '',
    nonimmigrant__gostaria_de_continuar_preenchendo_: mapGateComplementar(p.avaliacaoComplementarE2),

    // Experiência profissional — ORDENADA por recência (ver lib/empregos.js).
    // As propriedades do HubSpot são posições ROTULADAS ("Current Company",
    // "Previous Company #1"), mas o chat coleta na ordem que a pessoa digita e não
    // exige que o emprego atual venha primeiro. Sem ordenar, o slot "Current
    // Company" recebia emprego já encerrado — contradizendo o próprio rótulo.
    // Encontrado em lead real (auditoria de 2026-08-17).
    //
    // Nos caminhos de work visa a empresa vem em `nomeEmpresa` (a própria empresa
    // da pessoa), não no histórico profissional.
    company:  emp[0].nome  || p.nomeEmpresa || '',
    industry: emp[0].ramo  || '',
    // `info` como reserva também aqui: se o emprego mais recente for do tipo
    // pergunta livre (só emp3Info), sem isso o cargo se perderia. O slot #2 já
    // fazia esse fallback; a assimetria era acidental.
    jobtitle: emp[0].cargo || emp[0].info || p.profissao || '',
    // "Profession" no CRM (job_function). NAO e o mesmo que `jobtitle`: ali vai o
    // CARGO no emprego atual ("Gerente de Projetos"), aqui vai a PROFISSAO declarada
    // ("Engenheiro(a)"), que vem de pi_profissao no chat. A propriedade existia e
    // nunca era gravada: os poucos contatos com valor foram preenchidos a mao.
    //
    // Texto livre digitado pela pessoa, entao passa por trim. Vazio nao e enviado: o
    // filtro no fim desta funcao remove string vazia, e mandar '' APAGARIA o valor
    // que o time preencheu na mao.
    job_function: (p.profissao || '').trim(),
    company_start_date: mapData(emp[0].entrada),
    // Data de SAÍDA usa mapLeaveDate, não mapData. O mapData descarta "atual" de
    // propósito, porque não faz sentido numa data de ENTRADA — mas numa data de
    // saída "atual" é a informação: o emprego é o corrente.
    company_leave_date: mapLeaveDate(emp[0].saida),

    // 2ª empresa (Previous Company #1)
    previous_company__1:                emp[1].nome  || '',
    previous_company_industry:          emp[1].ramo  || '',
    job_title_at_previous_company:      emp[1].cargo || '',
    start_date__previous_company__1:    mapData(emp[1].entrada),
    leave_date__previous_company__1:    mapLeaveDate(emp[1].saida),

    // 3ª empresa (Previous Company #2)
    previous_company__2:                emp[2].nome  || '',
    job_title__previous_company__2:     emp[2].cargo || emp[2].info || '',
    previous_company__2_industry:       emp[2].ramo  || '',
    start_date__previous_company__2:    mapData(emp[2].entrada),
    previous_company__2__leave_date:    mapLeaveDate(emp[2].saida),

    // Experiências fora das três empresas: a pergunta do fim do bloco
    // (expAdicionais, autônomo/freelancer/4ª empresa em diante) e a resposta da
    // conferência de datas (expNaoListada). Iam só para a propriedade de
    // FORMAÇÃO acadêmica abaixo, onde ninguém procura histórico de emprego.
    // Destino certo desde 2026-12-09: "[EB2-NIW] Additional Professional
    // Experience Details", texto livre.
    additional_professional_experience_notes: experienciasAdicionais(p),

    // MANTIDA por enquanto: falta confirmar se algum relatório ou workflow do
    // HubSpot lê esta propriedade antes de parar de preenchê-la.
    nonimmigrant__descricao_da_formacao_academica_e_profissional: p.expNaoListada || '',

    // Explicação da lacuna no histórico (pe_gap_check, texto livre). Vem no formato
    // "MM/AAAA–MM/AAAA: motivo". A lacuna é ponto fraco na avaliação de EB-2 NIW e
    // sem este campo o CRM mostrava o buraco e escondia a resposta — quem atende
    // perguntava de novo algo que a pessoa já tinha respondido.
    employment_gap_explanation: p.gapExplicacao || '',

    // Formação acadêmica (1ª)
    degree:          p.grauFormacao || p.grauFormacaoDiag || '',
    school:          p.instAcad1 || '',
    field_of_study:  p.curso1    || '',
    graduation_status: p.acStatus1   ? (p.acStatus1.includes('conclu') ? 'Completed' : p.acStatus1) : '',
    graduation_date: p.acConclusao1  || '',
    education_start_date: mapData(p.acInicio1),

    // Formação acadêmica (2ª)
    school_2:           p.instAcad2 || '',
    field_of_study_2:   p.curso2    || '',
    graduation_2_status: p.acStatus2 ? (p.acStatus2.includes('conclu') ? 'Completed' : p.acStatus2) : '',
    graduation_date_2:  p.acConclusao2 || '',
    school_2_start_date: mapData(p.acInicio2),
    postgraduate_type_2: p.nivelAcad2 || '',

    // Prazo de mudança
    when_do_you_plan_to_start_your_immigration_process_: mapPrazoMudanca(p.prazoMudanca),

    // EB-1A / O-1 critérios adicionais — cada critério tem a SUA propriedade
    // "- Detailed". Antes, `o1_artes` e `o1_artigos` ficavam de fora das
    // cadeias (nunca chegavam) e `o1_midia` era gravado na propriedade
    // "- Resumed", que é preenchida por outro processo com S/N.
    nonimmigrant__comprovacoes_de_que_seu_trabalho_foi_exibido_em_exposicoes_ou_mostras_artisticas: p.eb1_exposicoes || p.o1_exposicoes || '',
    nonimmigrant__evidencias_de_suas_contribuicoes_originais_cientificas__academicas__artisticas__atlet: p.eb1_contrib || p.o1_contrib || '',
    nonimmigrant__evidencias_de_material_publicado_sobre_voce: p.eb1_midia || p.o1_midia || '',
    nonimmigrant__provas_de_sucessos_comerciais: p.eb1_artes || p.o1_artes || '',
    nonimmigrant__evidencia_de_sua_autoria_de_artigos_academicos_em_publicacoes_profissionais: p.eb1_artigos || p.o1_artigos || '',

    utm_source:       utm?.utm_source       || '',
    utm_medium:       utm?.utm_medium       || '',
    utm_campaign:     utm?.utm_campaign     || '',
    utm_content:      utm?.utm_content      || '',
    utm_term:         utm?.utm_term         || '',
    utm_affiliatetype: utm?.utm_affiliatetype || '',
    utm_affiliatename: utm?.utm_affiliatename || '',

    // Status do funil do VisaFit (visafit_response_type), separado do VisaMatch.
    // A antiga typeform_response_type NÃO é mais escrita pelo VisaMatch (pode ser
    // usada por outros fluxos — não a tocamos, apenas deixamos de participar dela).
    [RESPONSE_PROP]: responseType,
  };

  return Object.fromEntries(
    Object.entries(props).filter(([, v]) => v !== undefined && v !== '')
  );
}

// Resolve ID de contato HubSpot por email (primário ou alias)
async function resolveHubSpotId(token, email) {
  const r1 = await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${encodeURIComponent(email)}?idProperty=email`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  if (r1.ok) return (await r1.json()).id;

  const r2 = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/search', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filterGroups: [
        { filters: [{ propertyName: 'email', operator: 'EQ', value: email }] },
        { filters: [{ propertyName: 'hs_additional_emails', operator: 'CONTAINS_TOKEN', value: email }] }
      ],
      properties: ['email', 'hs_additional_emails'],
      limit: 1
    })
  });
  if (r2.ok) {
    const body = await r2.json();
    if (body.results?.length) return body.results[0].id;
  }
  return null;
}

async function _doRequest(token, method, url, properties) {
  const res = await fetch(url, {
    method,
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ properties })
  });
  if (res.ok) return { ok: true, body: await res.json() };
  const text = await res.text();
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (_) {}
  // Strip read-only or invalid-option fields and retry once
  if (res.status === 400 && parsed?.errors?.length) {
    const badFields = parsed.errors
      .filter(e => e.code === 'INVALID_OPTION' || e.code === 'READ_ONLY_VALUE')
      .map(e => e.context?.propertyName?.[0]).filter(Boolean);
    // NUNCA remove silenciosamente a propriedade de status: se o HubSpot rejeitar
    // visafit_response_type, isso é falha real (deixaria o funil em branco).
    // Retorna erro para registro e reprocessamento.
    const STATUS_PROPS = [RESPONSE_PROP];
    if (badFields.some(f => STATUS_PROPS.includes(f))) {
      return { ok: false, status: res.status, text, statusRejected: true };
    }
    if (badFields.length) {
      const stripped = Object.fromEntries(Object.entries(properties).filter(([k]) => !badFields.includes(k)));
      console.warn('HubSpot: retrying without invalid fields:', badFields);
      const res2 = await fetch(url, {
        method,
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ properties: stripped })
      });
      if (res2.ok) return { ok: true, body: await res2.json() };
      return { ok: false, status: res2.status, text: await res2.text() };
    }
  }
  return { ok: false, status: res.status, text };
}

// Upsert contato + retorna { hubspotId, error }
// Propriedades que o time preenche A MAO no CRM e que a integracao nao pode
// sobrescrever quando ja tem conteudo.
//
// So faz sentido no PATCH (contato que ja existe). No POST o contato esta nascendo,
// entao nao ha nada para preservar.
const NAO_SOBRESCREVER = ['job_function'];

// Remove do payload as propriedades protegidas que JA tem valor no contato.
//
// A leitura extra so acontece quando o payload realmente traz alguma delas: sem
// isso, todo lead parcial pagaria uma chamada a mais ao HubSpot a toa.
//
// Falha de leitura NAO trava a gravacao: nesse caso segue com o payload original.
// Perder o dado novo por causa de um GET instavel seria pior que o risco de
// sobrescrever, que e o caso raro.
async function semSobrescreverPreenchidas(token, contatoId, properties) {
  const alvos = NAO_SOBRESCREVER.filter(k => properties[k] !== undefined && properties[k] !== '');
  if (!alvos.length) return properties;
  try {
    const r = await fetch(
      `https://api.hubapi.com/crm/v3/objects/contacts/${contatoId}?properties=${alvos.join(',')}`,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    if (!r.ok) return properties;
    const atuais = (await r.json()).properties || {};
    const copia = { ...properties };
    for (const k of alvos) {
      const atual = atuais[k];
      if (atual !== undefined && atual !== null && String(atual).trim() !== '') delete copia[k];
    }
    return copia;
  } catch (_) {
    return properties;
  }
}

async function upsertContact(token, properties) {
  const postResult = await _doRequest(token, 'POST', 'https://api.hubapi.com/crm/v3/objects/contacts', properties);

  if (postResult.ok) return { hubspotId: postResult.body.id };

  if (postResult.status === 409) {
    let conflict = null;
    try { conflict = JSON.parse(postResult.text); } catch (_) {}
    const inlineId = conflict?.message?.match(/ID:\s*(\d+)/i)?.[1]
      || (conflict?.error === 'CONTACT_EXISTS' ? conflict?.identityProfile?.vid : null);
    const resolvedId = inlineId || await resolveHubSpotId(token, properties.email);

    if (!resolvedId) {
      return { error: `409 + contato não localizado via search. Conflict: ${postResult.text}` };
    }

    // Contato ja existe: e aqui, e so aqui, que a integracao pode passar por cima de
    // algo preenchido a mao. Ver NAO_SOBRESCREVER.
    const propsPatch = await semSobrescreverPreenchidas(token, resolvedId, properties);
    const patchResult = await _doRequest(token, 'PATCH', `https://api.hubapi.com/crm/v3/objects/contacts/${resolvedId}`, propsPatch);
    if (patchResult.ok) return { hubspotId: resolvedId };
    return { error: `PATCH ${resolvedId} HTTP ${patchResult.status}: ${patchResult.text}` };
  }

  return { error: `HTTP ${postResult.status}: ${postResult.text}` };
}

// Lê o status atual do funil VisaMatch do contato (para impedir regressões de estado).
// Considera EXCLUSIVAMENTE visafit_response_type. A antiga typeform_response_type
// NÃO é consultada nem usada como fallback (pode conter valor legado de outro fluxo).
async function getContactResponseType(token, email) {
  try {
    const id = await resolveHubSpotId(token, email);
    if (!id) return { id: null, status: null };
    const r = await fetch(
      `https://api.hubapi.com/crm/v3/objects/contacts/${id}?properties=${RESPONSE_PROP}`,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    if (!r.ok) return { id, status: null };
    const b = await r.json();
    const status = b.properties?.[RESPONSE_PROP] || null;
    return { id, status };
  } catch (e) {
    return { id: null, status: null };
  }
}

// Upsert idempotente COM regra de transição (sem status → staged → completed).
// Um evento 'staged' nunca rebaixa um contato já 'completed'.
// Obs.: o "Marketing contact status" NÃO é definível via API (hs_marketable_status
// é read-only e não há endpoint REST). A conversão em Marketing contact é feita
// pelo padrão por integração (Settings do Private App) e por workflow/import.
// Retorna { hubspotId, error, skipped }.
async function upsertContactStatus(token, properties, status) {
  if (!RESPONSE_TYPES.includes(status)) {
    return { error: `status inválido: "${status}"` };
  }
  if (status === 'staged') {
    const cur = await getContactResponseType(token, properties.email);
    if (cur.status === 'completed') {
      // Não regride: mantém o estado mais avançado.
      return { hubspotId: cur.id, skipped: true };
    }
  }
  return upsertContact(token, properties);
}

// Envia ao HubSpot e, se ele recusar por e-mail inválido, tenta UMA vez com o
// domínio corrigido.
//
// POR QUE: erro de digitação no domínio (`gmail.comm`) fazia o contato não entrar no
// CRM e o lead se perder — ninguém liga para a pessoa. Dois casos reais em agosto de
// 2026, um deles análise completa.
//
// LIMITES DE PROPÓSITO:
//  • Só tenta em erro de e-mail. Em erro de token, propriedade ou rede, corrigir
//    seria mascarar problema real.
//  • Só UMA tentativa. Se o corrigido também falhar, para e devolve o erro original,
//    porque aí não é digitação — é domínio inventado (`will@will.will`) e precisa de
//    gente decidindo.
//  • Devolve `emailCorrigido` para quem chamou registrar a troca. Mudar o e-mail de
//    alguém é alteração de dado: tem de ficar rastreável.
async function upsertContactComCorrecao(token, properties, status) {
  const primeira = await upsertContactStatus(token, properties, status);
  if (primeira.hubspotId || !primeira.error) return primeira;
  if (!ehErroDeEmail(primeira.error)) return primeira;

  const corrigido = corrigeEmail(properties.email);
  if (!corrigido || corrigido === properties.email) return primeira;

  console.warn(`[hubspot] e-mail recusado (${properties.email}); tentando com domínio corrigido: ${corrigido}`);
  const segunda = await upsertContactStatus(token, { ...properties, email: corrigido }, status);
  if (segunda.hubspotId) {
    console.log(`[hubspot] aceito com o e-mail corrigido: ${properties.email} → ${corrigido}`);
    return { ...segunda, emailCorrigido: corrigido, emailOriginal: properties.email };
  }
  // Corrigido também falhou: devolve o erro ORIGINAL, que descreve o que a pessoa
  // digitou de fato, e sinaliza que a correção foi tentada.
  return { ...primeira, tentouCorrigir: corrigido };
}

// Cria Note associada ao contato (não lança exceção se falhar)
async function createNote(token, hubspotId, body) {
  try {
    const r = await fetch('https://api.hubapi.com/crm/v3/objects/notes', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        properties: { hs_note_body: body, hs_timestamp: new Date().toISOString() },
        associations: [{
          to: { id: String(hubspotId) },
          types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }]
        }]
      })
    });
    if (!r.ok) console.error('HubSpot note HTTP:', r.status, await r.text());
  } catch (e) {
    console.error('HubSpot note error:', e.message);
  }
}

// Upload de arquivo para o HubSpot Files API → retorna fileId
async function uploadFile(token, buffer, filename) {
  try {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: 'application/pdf' }), filename);
    form.append('folderPath', '/visafit-relatorios');
    form.append('options', JSON.stringify({ access: 'PRIVATE', overwrite: true }));
    const r = await fetch('https://api.hubapi.com/files/v3/files', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` },
      body: form
    });
    if (!r.ok) { console.error('HubSpot file upload HTTP:', r.status, await r.text()); return null; }
    const data = await r.json();
    return data.id || null;
  } catch (e) {
    console.error('HubSpot file upload error:', e.message);
    return null;
  }
}

// Cria nota com anexo (hs_attachment_ids) associada ao contato
async function createNoteWithAttachment(token, hubspotId, body, fileId) {
  try {
    const props = { hs_note_body: body, hs_timestamp: new Date().toISOString() };
    if (fileId) props.hs_attachment_ids = String(fileId);
    const r = await fetch('https://api.hubapi.com/crm/v3/objects/notes', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        properties: props,
        associations: [{
          to: { id: String(hubspotId) },
          types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }]
        }]
      })
    });
    if (!r.ok) { console.error('HubSpot note+attachment HTTP:', r.status, await r.text()); return false; }
    return true;
  } catch (e) {
    console.error('HubSpot note+attachment error:', e.message);
    return false;
  }
}

export { upsertContactComCorrecao, buildHubSpotProperties, upsertContact, upsertContactStatus, getContactResponseType, createNote, resolveHubSpotId, uploadFile, createNoteWithAttachment, RESPONSE_TYPES };
