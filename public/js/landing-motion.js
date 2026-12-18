// Movimento da landing: seções sobem ao entrar na tela e a frase de destaque
// acende palavra por palavra. IntersectionObserver, nunca listener de scroll.
export function initLandingMotion(root = document) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tagline = root.querySelector('[data-tagline]');
  if (tagline && !tagline.dataset.split) {
    tagline.dataset.split = '1';
    const text = tagline.textContent.trim();
    tagline.setAttribute('aria-label', text);
    const esc = w => w.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    // Uma frase por linha no desktop (.l vira bloco a partir de 960px).
    const sentences = text.match(/[^.!?]+[.!?]*/g).map(t => t.trim());
    tagline.innerHTML = sentences.map(t => `<span class="l">${t.split(/\s+/).map(w => `<span class="w" aria-hidden="true">${esc(w)}</span>`).join(' ')}</span>`).join(' ');
  }
  if (reduced || !('IntersectionObserver' in window)) {
    tagline?.querySelectorAll('.w').forEach(w => w.classList.add('is-on'));
    return;
  }
  const sections = root.querySelectorAll('.bento__head, .bento__grid, .tagline, .contrast__inner, .lp-foot__cta');
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px 15% 0px' });
  // O que já aparece na tela ao abrir (ou quase) entra visível, sem esperar a rolagem.
  const limite = innerHeight * 1.15;
  sections.forEach(s => {
    if (s.getBoundingClientRect().top < limite) return;
    s.classList.add('reveal'); io.observe(s);
  });

  // Cada palavra acende ao cruzar a linha a 65% da altura da tela, em ordem de leitura.
  const wordIo = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-on'); wordIo.unobserve(e.target); }
  }, { rootMargin: '0px 0px -20% 0px' });
  tagline?.querySelectorAll('.w').forEach(w => wordIo.observe(w));
}
