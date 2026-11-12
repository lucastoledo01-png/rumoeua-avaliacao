// Regras de navegação do fluxo, sem DOM (testadas no Node).

// O lápis vale até o lead ser enviado. Durante o envio também fica bloqueado:
// senão o lead salvo e a tela final divergem das respostas editadas.
export function canEdit({ stage, sending }) {
  return stage !== 'done' && !sending;
}

// Mensagens do guia depois de uma resposta. Quem já abriu o relatório por conta própria
// recebe a versão sem a menção a ele (e sem o gatilho do dedinho), quando ela existir.
export function afterMessages(messages, qId, reportSeen) {
  if (reportSeen && messages.afterIfReportSeen?.[qId]) return messages.afterIfReportSeen[qId];
  return messages.after?.[qId] ?? [];
}

// Envio do lead: depois de 2 falhas de rede ou do servidor (5xx), libera o diagnóstico
// e guarda o lead para reenviar sozinho. Erro de validação (4xx) nunca libera.
export function shouldFailOpen(failures, status) {
  const serverOrNetwork = status === 0 || status >= 500;
  return failures >= 2 && serverOrNetwork;
}

// Contador do botão Relatório (celular): só sobe em marcos, não a cada mudança de nota.
export function milestoneBump({ freshBadges = 0, blockDone = false }) {
  return freshBadges + (blockDone ? 1 : 0);
}
