// Geometria pura (sem DOM), testada no Node.

export function overlapArea(a, b) {
  if (!a || !b) return 0;
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

// Escolhe onde mostrar os toasts para não cobrir as opções da pergunta aberta.
// candidates: { top: Rect, bottom: Rect }. Sem conflito, fica no padrão;
// se as duas cobrem, vai para a que cobre menos.
export function pickToastPosition(answerRect, candidates, fallback = 'bottom') {
  if (!answerRect) return fallback;
  const other = fallback === 'top' ? 'bottom' : 'top';
  const here = overlapArea(answerRect, candidates[fallback]);
  if (here === 0) return fallback;
  const there = overlapArea(answerRect, candidates[other]);
  return there < here ? other : fallback;
}
