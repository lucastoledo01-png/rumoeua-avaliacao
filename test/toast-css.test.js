import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/css/app.css', import.meta.url), 'utf8');
const report = readFileSync(new URL('../public/js/report.js', import.meta.url), 'utf8');

// placeToasts() troca o data-pos da pilha (topo/pé) para medir as duas posições a cada
// mensagem nova e a cada rolagem. Se a animação do toast depender desse atributo, cada
// medição reinicia a entrada (opacidade volta a 0) e o aviso de conquista pisca.
test('a animação do toast não depende do data-pos da pilha', () => {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const offenders = rules
    .filter(([, sel, body]) => /\.toasts\[data-pos[^\]]*\][^,{]*\.toast/.test(sel) && /animation/.test(body))
    .map(([, sel]) => sel.trim());
  assert.deepEqual(offenders, []);
});

test('no celular, o toast que nasce no topo entra e sai pelo topo', () => {
  assert.ok(/\.toast\[data-enter="top"\]\s*\{\s*animation-name:\s*toast-in-top/.test(css), 'CSS: entrada pelo topo via data-enter');
  assert.ok(/\.toast\[data-enter="top"\]\.is-leaving\s*\{\s*animation-name:\s*toast-out-top/.test(css), 'CSS: saída pelo topo via data-enter');
  assert.ok(/toast\.dataset\.enter\s*=\s*toastsRoot\.dataset\.pos/.test(report), 'report.js: fixa a direção ao criar o toast');
});
