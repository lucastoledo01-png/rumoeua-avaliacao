// Regras de navegação do fluxo, sem DOM (testadas no Node).

// O lápis vale até o lead ser enviado. Durante o envio também fica bloqueado:
// senão o lead salvo e a tela final divergem das respostas editadas.
export function canEdit({ stage, sending }) {
  return stage !== 'done' && !sending;
}
