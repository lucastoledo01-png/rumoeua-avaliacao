// Mensagem pronta para o WhatsApp do parceiro, montada com o resultado da avaliação. Sem DOM.
import { QUESTIONS } from './script.js';
import { cleanName } from './text.js';

const optionLabel = (id, value) => QUESTIONS.find(q => q.id === id)?.options?.find(o => o.value === value)?.label ?? '';
const MAX_FORTES = 3;

// "Pergunta: resposta" do diagnóstico vira só "Pergunta" (o SDR não precisa do detalhe).
// Formação e Habilidades dizem mais pela resposta ("Mestrado") do que pelo título.
const PELA_RESPOSTA = new Set(['Formação', 'Habilidades']);
const curto = f => {
  const [titulo, ...resto] = String(f).split(':');
  return PELA_RESPOSTA.has(titulo.trim()) && resto.length ? resto.join(':').trim() : titulo.trim();
};
const fortesCurtos = fortes => [...new Set((fortes ?? []).map(curto).filter(Boolean))].slice(0, MAX_FORTES);

export function buildWhatsappText({ answers = {}, results = {}, diagnosis = {}, brand = 'RumoEUA' }) {
  const nome = cleanName(answers.nome);
  const area = optionLabel('profissao', answers.profissao);
  const formacao = optionLabel('formacao', answers.formacao);
  const lines = [];

  lines.push(nome ? `Olá! Meu nome é ${nome}.` : 'Olá!');
  const perfil = [area && `Atuo em ${area}`, formacao && `formação: ${formacao}`].filter(Boolean).join(', ');
  if (perfil) lines.push(`${perfil}.`);

  const top = results.top;
  lines.push(top
    ? `Fiz a avaliação do ${brand} e o meu caminho foi o ${top.visto} (${top.title}), ${top.score > 0 ? `com nota ${top.score}, ` : ''}${top.label}.`
    : `Fiz a avaliação do ${brand} e ainda não tenho um visto compatível.`);

  const b = diagnosis.planoB;
  if (b) lines.push(b.score > 0 ? `Plano B: ${b.visto}, com nota ${b.score}.` : `Plano B: ${b.visto}.`);

  const fortes = fortesCurtos(diagnosis.fortes);
  if (fortes.length) lines.push(`Pontos fortes: ${fortes.join(', ')}.`);

  lines.push('Gostaria de iniciar o meu processo imigratório.');
  return lines.join('\n');
}

export function whatsappLink(number, text) {
  const digits = String(number ?? '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : '';
}
