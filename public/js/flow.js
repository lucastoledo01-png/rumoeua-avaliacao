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
