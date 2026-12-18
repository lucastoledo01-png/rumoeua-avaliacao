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
