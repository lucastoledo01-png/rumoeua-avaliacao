// Lead concluído: recalcula as notas no servidor (não confia no navegador), grava no
// Supabase e, sem segurar a resposta, envia ao HubSpot com o mapeamento do VisaMatch.
// Conversa parcial NUNCA vai ao HubSpot: fica só no Supabase (painel).
import { calcScore, getClass, parceiroDoVisto } from '../public/js/scoring.js';
import { buildHubSpotProperties, upsertContactComCorrecao, createNote } from './hubspot/hubspot.js';

const VISTOS = ['EB-2 NIW', 'EB-1A', 'O-1', 'L-1', 'E-2', 'H-1B', 'Family Based'];
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_affiliatetype', 'utm_affiliatename', 'gclid', 'fbclid'];

export function cleanUtm(utm) {
  const out = {};
  for (const k of UTM_KEYS) if (typeof utm?.[k] === 'string' && utm[k].trim()) out[k] = utm[k].trim().slice(0, 200);
  return out;
}

// Mesma regra do resultado do VisaMatch (§1.6): candidatos = vistos da conversa,
// fica só quem tem nota >= 0, principal = maior nota (empate: o primeiro da lista).
export function diagnose(profile, vistosDaConversa) {
  const candidatos = (Array.isArray(vistosDaConversa) ? vistosDaConversa : []).filter(v => VISTOS.includes(v));
  const notas = Object.fromEntries(candidatos.map(v => [v, calcScore(v, profile)]));
  const vistos = candidatos.filter(v => notas[v] >= 0);
  if (!vistos.length || profile?._semPerfil) {
    return { semPerfil: true, visto: null, score: 0, classificacao: 'Em Desenvolvimento', partner: 'phoenix', vistos: [], notas };
  }
  const visto = vistos.reduce((a, b) => (notas[b] > notas[a] ? b : a));
  const score = notas[visto];
  const { classificacao } = getClass(score, visto);
  return { semPerfil: false, visto, score, classificacao, partner: parceiroDoVisto(visto, classificacao, profile), vistos, notas };
}

export async function syncHubspot({ token, store, leadId, nome, email, whatsapp, diag, profile, utm }) {
  if (!token) { await store.updateLead(leadId, { hubspot_status: 'ignorado', hubspot_error: 'HUBSPOT_TOKEN ausente' }); return; }
  let props;
  try {
    props = buildHubSpotProperties(nome, email, whatsapp, diag.visto, diag.score, profile, utm, 'completed');
    const { hubspotId, error, emailCorrigido } = await upsertContactComCorrecao(token, props, 'completed');
    if (!hubspotId) throw new Error(error || 'HubSpot não devolveu id');
    await store.updateLead(leadId, {
      hubspot_status: 'enviado', hubspot_contact_id: String(hubspotId), hubspot_error: null,
      hubspot_synced_at: new Date().toISOString(),
      ...(emailCorrigido ? { email: emailCorrigido, profile: { ...profile, _email_original: email } } : {}),
    });
    const lista = diag.vistos.map(v => `${v}: ${diag.notas[v]}`).join('\n');
    await createNote(token, hubspotId, `✅ Preencheu VisaFit (Rumo EUA)\nVisto: ${diag.visto || 'sem perfil definido'}\nScore: ${diag.score}${lista ? '\n\n' + lista : ''}`);
  } catch (err) {
    console.error('[hubspot] lead', leadId, 'falhou:', err.message);
    await store.updateLead(leadId, { hubspot_status: 'erro', hubspot_error: String(err.message).slice(0, 500) }).catch(() => {});
  }
}
