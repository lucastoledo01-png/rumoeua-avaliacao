// Mesma captura do VisaMatch (captureUTMs): as 7 chaves, guardadas no aparelho.
// URL com alguma UTM substitui o que estava salvo; sem UTM, vale a última salva.
export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_affiliatetype', 'utm_affiliatename'];
export const UTM_STORAGE_KEY = 'visafit_utms';

export function captureUtms(search, storage) {
  const params = new URLSearchParams(search);
  const found = {};
  for (const k of UTM_KEYS) if (params.get(k)) found[k] = params.get(k);
  // Links antigos (bio do Instagram) usam affiliate_type/affiliate_name, sem o prefixo utm_.
  for (const k of ['affiliatetype', 'affiliatename']) {
    const v = params.get(k.replace('affiliate', 'affiliate_'));
    if (v && !found[`utm_${k}`]) found[`utm_${k}`] = v;
  }
  if (Object.keys(found).length > 0) {
    try { storage?.setItem(UTM_STORAGE_KEY, JSON.stringify(found)); } catch { /* aba privada */ }
    return found;
  }
  try { return JSON.parse(storage?.getItem(UTM_STORAGE_KEY) || 'null') || {}; } catch { return {}; }
}
