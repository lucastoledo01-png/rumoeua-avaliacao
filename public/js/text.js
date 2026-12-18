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

const semAcento = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Forma "sonora" do nome para achar xará: sem acento, k vira c, letras repetidas viram uma
// e o s final cai. Lucas, Lukas, Lucasss, Lucass, Luca, Lucca e Luccas viram todos "luca".
const somDoNome = s => semAcento(s).replace(/k/g, 'c').replace(/(.)\1+/g, '$1').replace(/s$/, '');

// Como o guia chama a pessoa: "xará" se o primeiro nome soa igual ao dele, senão o primeiro nome.
export function tratamento(nome, guia) {
  const primeiro = firstName(nome);
  const guiaNome = firstName(guia);
  return primeiro && guiaNome && somDoNome(primeiro) === somDoNome(guiaNome) ? 'xará' : primeiro;
}

// Troca {chave} pelo valor escapado. Placeholders sem valor ficam como estão.
export function interpolate(tpl, vars = {}) {
  return String(tpl).replace(/\{(\w+)\}/g, (m, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? escapeHtml(vars[key]) : m);
}
