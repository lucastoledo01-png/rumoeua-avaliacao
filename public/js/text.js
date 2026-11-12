// Utilitários de texto. Todo valor vindo do usuário passa por escapeHtml antes de ir para innerHTML.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, ch => ESCAPES[ch]);
}

export const NAME_MAX = 60;

export function cleanName(s) {
  return String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);
}

export function firstName(nome) {
  return cleanName(nome).split(' ')[0] || '';
}

// Troca {chave} pelo valor escapado. Placeholders sem valor ficam como estão.
export function interpolate(tpl, vars = {}) {
  return String(tpl).replace(/\{(\w+)\}/g, (m, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? escapeHtml(vars[key]) : m);
}
