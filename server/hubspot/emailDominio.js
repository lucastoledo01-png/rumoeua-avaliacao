// Copiado do VisaMatch (backend/src/lib/emailDominio.js) em 18/12/2026, sem mudar a lógica:
// só CommonJS para ES modules. Ao corrigir algo aqui, conferir se vale lá também.
// Correção de erro de DIGITAÇÃO no domínio do e-mail.
//
// POR QUE EXISTE: o HubSpot rejeita e-mail cujo domínio não existe
// (`INVALID_EMAIL`) e o contato simplesmente não entra no CRM — ninguém liga para a
// pessoa. Casos reais de agosto de 2026: `marcelo.matosao@gmail.comm` e
// `eduardamichelsen@gmail.cmo`, um deles uma análise COMPLETA com visto e score.
//
// A validação de formato aceita os dois, e está certa: sintaticamente são e-mails
// válidos. Quem sabe que o domínio não existe é o HubSpot, e aí o lead já se perdeu.
//
// O padrão é ESPELHO de `sugereDominio` no frontend (frontend/index.html), que
// pergunta à pessoa antes de seguir. Aqui é a segunda linha de defesa, para quem
// passou. Os dois precisam mudar juntos — há teste de paridade em
// scratchpad/teste-email-dominio.js.

const DOMINIOS_COMUNS = [
  'gmail.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com',
  'yahoo.com', 'yahoo.com.br', 'icloud.com', 'me.com',
  'uol.com.br', 'bol.com.br', 'terra.com.br', 'globo.com',
];

// Distância de edição. Só interessa saber se é 1 ou 2 trocas.
function distancia(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const m = a.length, n = b.length;
  let ant = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    ant = cur;
  }
  return ant[n];
}

// Domínio correto provável, ou null. Distância até 2 cobre "comm", "cmo", "hotmial".
// Distância 3 fica FORA de propósito: seria adivinhação, e o limite maior passaria a
// sugerir correção para domínio corporativo legítimo.
function sugereDominio(email) {
  const s = String(email == null ? '' : email).trim();
  const at = s.lastIndexOf('@');
  if (at < 0) return null;
  const dom = s.slice(at + 1).toLowerCase().trim();
  if (!dom || DOMINIOS_COMUNS.includes(dom)) return null;
  let melhor = null, menor = 99;
  for (const d of DOMINIOS_COMUNS) {
    const dist = distancia(dom, d);
    if (dist < menor) { menor = dist; melhor = d; }
  }
  return (menor >= 1 && menor <= 2) ? melhor : null;
}

// E-mail com o domínio corrigido, ou null se não há correção provável.
function corrigeEmail(email) {
  const sug = sugereDominio(email);
  if (!sug) return null;
  const s = String(email).trim();
  return s.slice(0, s.lastIndexOf('@') + 1) + sug;
}

// O erro do HubSpot é de e-mail inválido? Só nesse caso vale tentar corrigir —
// tentar em erro de token, de propriedade ou de rede seria mascarar problema real.
function ehErroDeEmail(erro) {
  return /INVALID_EMAIL|Email address .* is invalid/i.test(String(erro == null ? '' : erro));
}

export { DOMINIOS_COMUNS, sugereDominio, corrigeEmail, ehErroDeEmail, distancia };
