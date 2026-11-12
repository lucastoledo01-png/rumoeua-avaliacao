// Validação de WhatsApp (BR/US) e e-mail. Usado no navegador (lead.js) e no servidor.

const onlyDigits = s => String(s ?? '').replace(/\D/g, '');

export function normalizePhone(raw, country) {
  const d = onlyDigits(raw);
  if (country === 'BR' && d.startsWith('55') && (d.length === 12 || d.length === 13)) return d.slice(2);
  if (country === 'US' && d.startsWith('1') && d.length === 11) return d.slice(1);
  return d;
}

export function isValidPhone(digits, country) {
  const d = onlyDigits(digits);
  if (country === 'US') return d.length === 10;
  if (d.length !== 10 && d.length !== 11) return false;
  if (Number(d.slice(0, 2)) < 11) return false;
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11 && d[2] !== '9') return false;
  return true;
}

// Máscara progressiva: funciona com o número ainda incompleto, enquanto a pessoa digita.
export function maskPhone(digits, country) {
  if (country === 'US') {
    const d = onlyDigits(digits).slice(0, 10);
    if (d.length <= 3) return d ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
    return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  }
  const d = onlyDigits(digits).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(s) {
  return typeof s === 'string' && EMAIL_RE.test(s);
}

// "+55..." → BR, "+1..." → US. Usado pelo servidor para validar o lead recebido.
export function parseWhatsapp(full) {
  const s = String(full ?? '').trim();
  const country = s.startsWith('+1') ? 'US' : 'BR';
  const digits = normalizePhone(s, country);
  return { country, digits, valid: isValidPhone(digits, country) };
}

// "+5511987654321" → "+55 (11) 98765-4321" (para a bolha do contato enviado).
export function formatWhatsapp(full) {
  const { country, digits } = parseWhatsapp(full);
  return `${country === 'US' ? '+1' : '+55'} ${maskPhone(digits, country)}`;
}
