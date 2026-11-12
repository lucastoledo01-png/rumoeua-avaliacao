// Destino dos leads. Por enquanto: uma linha JSON por lead em data/leads.jsonl.
// ⚠️ O disco do container no Easypanel pode ser apagado. Antes de produção,
// troque o corpo de saveLead por Supabase ou HubSpot (mesma assinatura).
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export async function saveLead(lead) {
  const file = resolve(process.env.LEADS_FILE ?? 'data/leads.jsonl');
  await mkdir(dirname(file), { recursive: true });
  await appendFile(file, JSON.stringify(lead) + '\n', 'utf8');
}
