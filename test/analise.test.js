import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analisar } from '../server/analise.js';

const s = (status, etapa, profile = {}, extra = {}) => ({ status, etapa, profile, answers: { pergunta: extra.pergunta ?? null, visto: extra.visto ?? null }, utm: extra.utm ?? {} });

test('análise: totais, abandono por etapa com a pergunta e por rota', () => {
  const r = analisar([
    s('completo', 'lead', { caminhoPrincipal: 'Através do meu perfil profissional', profissao: 'Engenheiro', grauFormacao: 'Mestrado' }),
    s('parcial', 'path_fundos_gc', { caminhoPrincipal: 'Através do meu perfil profissional', profissao: 'engenheiro ' }, { pergunta: 'Você tem fundos?' }),
    s('parcial', 'path_fundos_gc', { caminhoPrincipal: 'Através do meu perfil profissional', profissao: 'ENGENHEIRO' }, { pergunta: 'Você tem fundos?' }),
    s('parcial', 'contact_name', {}),
  ]);
  assert.deepEqual(r.totais, { iniciadas: 4, concluidas: 1, parciais: 3, conclusao: 25 });
  assert.equal(r.abandono[0].etapa, 'path_fundos_gc');
  assert.equal(r.abandono[0].n, 2);
  assert.equal(r.abandono[0].pergunta, 'Você tem fundos?');
  assert.equal(r.abandono[1].rotulo, 'Nome (primeira pergunta)');
  assert.equal(r.abandonoPorRota[0].rota, 'Através do meu perfil profissional');
  const prof = r.perfil.find(d => d.id === 'profissao');
  assert.deepEqual(prof.itens[0], { valor: 'Engenheiro', total: 3, concluidas: 1, taxa: 33.3 });
  assert.equal(prof.semResposta, 1);
});

test('análise: sem conversas não quebra', () => {
  const r = analisar([]);
  assert.equal(r.totais.iniciadas, 0);
  assert.deepEqual(r.abandono, []);
});

test('análise: funil, origem e série diária', () => {
  const agora = new Date().toISOString();
  const r = analisar([
    { status: 'completo', created_at: agora, profile: { caminhoPrincipal: 'A' }, answers: {}, utm: { utm_source: 'instagram', utm_campaign: 'feed' } },
    { status: 'parcial', created_at: agora, profile: { caminhoPrincipal: 'A' }, answers: { fim: true }, utm: { utm_source: 'instagram' } },
    { status: 'parcial', created_at: agora, profile: {}, answers: {}, utm: {} },
  ], [{ created_at: agora, partner: 'liv', visto: 'EB-2 NIW', utm: { utm_source: 'instagram', utm_campaign: 'feed' } }], { dias: 7 });
  assert.deepEqual(r.funil.map(f => f.n), [3, 2, 2, 1, 1]);
  assert.equal(r.funil[3].daAnterior, 50);
  const ig = r.origem.find(o => o.valor === 'instagram');
  assert.deepEqual([ig.conversas, ig.leads, ig.qualificados, ig.conversao], [2, 1, 1, 50]);
  assert.equal(r.diario.at(-1).conversas, 3);
  assert.equal(r.diario.at(-1).leads, 1);
  assert.equal(r.vistos[0].valor, 'EB-2 NIW');
});

test('análise: tempo de conversa, classes e notas', () => {
  const t0 = Date.parse('2026-12-20T12:00:00Z');
  const iso = m => new Date(t0 + m * 60000).toISOString();
  const r = analisar([
    { status: 'completo', created_at: iso(0), updated_at: iso(4), profile: {}, answers: {}, utm: {} },
    { status: 'completo', created_at: iso(0), updated_at: iso(6), profile: {}, answers: {}, utm: {} },
    { status: 'parcial', created_at: iso(0), updated_at: iso(1), profile: {}, answers: {}, utm: {} },
    { status: 'parcial', created_at: iso(0), updated_at: iso(300), profile: {}, answers: {}, utm: {} },
  ], [{ created_at: iso(5), score: 72, classificacao: 'Alta', partner: 'liv', utm: {} }, { created_at: iso(5), score: 0, classificacao: 'Em Desenvolvimento', partner: 'phoenix', utm: {} }]);
  assert.equal(r.tempo.medianaCompletas, 5);
  assert.equal(r.tempo.medianaParciais, 1);
  assert.deepEqual(r.tempo.faixas.map(f => f.completas), [0, 1, 1, 0, 0]);
  assert.deepEqual(r.classes.map(c => c.valor), ['Alta', 'Em Desenvolvimento']);
  assert.deepEqual(r.notas.map(n => n.leads), [1, 0, 0, 1, 0]);
});

test('análise: profissão junta masculino e feminino', () => {
  const r = analisar([
    { status: 'completo', profile: { profissao: 'Engenheira' }, answers: {}, utm: {} },
    { status: 'parcial', profile: { profissao: 'engenheiro' }, answers: {}, utm: {} },
  ]);
  const p = r.perfil.find(d => d.id === 'profissao').itens[0];
  assert.equal(p.valor, 'Engenheiro(a)');
  assert.equal(p.total, 2);
});

test('análise: série diária respeita data inicial e final', () => {
  const r = analisar([{ status: 'parcial', created_at: '2026-12-19T15:00:00Z', profile: {}, answers: {}, utm: {} }], [], { de: '2026-12-18', ate: '2026-12-20' });
  assert.deepEqual(r.diario.map(d => [d.dia, d.conversas]), [['2026-12-18', 0], ['2026-12-19', 1], ['2026-12-20', 0]]);
});

test('análise: taxas de conversão', () => {
  const s = (o = {}) => ({ status: 'parcial', profile: {}, answers: {}, utm: {}, ...o });
  const r = analisar([s(), s(), s({ answers: { fim: true } }), s({ status: 'completo' })], [{ partner: 'liv', utm: {} }]);
  assert.equal(r.taxas.inicioAoContato, 25);
  assert.equal(r.taxas.inicioAoFim, 50);
  assert.equal(r.taxas.abandonoNoContato, 50);
  assert.equal(r.taxas.contatoAQualificado, 100);
});

test('análise: conversas e leads por aparelho', () => {
  const r = analisar([
    { id: 'a', status: 'completo', answers: { dispositivo: 'celular' }, profile: {}, utm: {} },
    { id: 'b', status: 'parcial', answers: { dispositivo: 'celular' }, profile: {}, utm: {} },
    { id: 'c', status: 'parcial', answers: {}, profile: {}, utm: {} },
  ], [{ session_id: 'a', utm: {} }]);
  assert.deepEqual(r.dispositivos.map(d => [d.valor, d.conversas, d.leads]), [['Celular', 2, 1], ['Não registrado', 1, 0]]);
});
