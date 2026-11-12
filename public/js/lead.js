// Card de lead dentro do chat: e-mail + WhatsApp (BR/US) com máscara, validação e envio.
import { normalizePhone, isValidPhone, maskPhone, isValidEmail } from './validate.js';

const COUNTRIES = {
  BR: { ddi: '+55', max: 11, placeholder: '(11) 98765-4321', example: '(11) 98765-4321' },
  US: { ddi: '+1', max: 10, placeholder: '(415) 555-0123', example: '(415) 555-0123' },
};

const prefersReduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function appendLeadCard(chatRoot, { onSubmit }) {
  chatRoot.querySelector('[data-lead-card]')?.remove();

  const li = document.createElement('li');
  li.className = 'lead-card';
  li.dataset.leadCard = '';
  li.innerHTML = `
    <h3>Seu diagnóstico está pronto</h3>
    <p>Deixe seu e-mail e WhatsApp para liberar os pontos fortes, as lacunas e os alertas do seu perfil.</p>
    <form novalidate>
      <div class="lead-field">
        <label for="lead-email">E-mail</label>
        <input id="lead-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="voce@email.com" required>
      </div>
      <div class="lead-field">
        <label for="lead-phone">WhatsApp</label>
        <div class="phone-row">
          <select id="lead-country" name="country" aria-label="País do WhatsApp">
            <option value="BR">🇧🇷 +55</option>
            <option value="US">🇺🇸 +1</option>
          </select>
          <input id="lead-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="${COUNTRIES.BR.placeholder}" required>
        </div>
      </div>
      <p class="lead-error" role="alert"></p>
      <button class="btn btn--primary" type="submit">Liberar diagnóstico</button>
      <p class="lead-legal">Usamos seus dados só para falar com você sobre esta avaliação.</p>
    </form>`;

  const form = li.querySelector('form');
  form.style.display = 'grid';
  form.style.gap = 'var(--s-3)';
  const email = li.querySelector('#lead-email');
  const country = li.querySelector('#lead-country');
  const phone = li.querySelector('#lead-phone');
  const error = li.querySelector('.lead-error');
  const button = form.querySelector('button[type="submit"]');
  let sending = false;

  // Máscara ao digitar, preservando a posição do cursor (conta os dígitos antes dele).
  function remask() {
    const c = country.value;
    const raw = phone.value;
    const caret = phone.selectionStart ?? raw.length;
    const before = raw.slice(0, caret).replace(/\D/g, '').length;
    const allDigits = raw.replace(/\D/g, '');
    const normalized = normalizePhone(raw, c);
    const removed = allDigits.length - normalized.length; // +55 / +1 colado
    const digits = normalized.slice(0, COUNTRIES[c].max);
    const masked = maskPhone(digits, c);
    phone.value = masked;
    let want = Math.max(0, Math.min(before - removed, digits.length));
    let pos = 0;
    while (pos < masked.length && want > 0) { if (/\d/.test(masked[pos])) want--; pos++; }
    if (document.activeElement === phone) phone.setSelectionRange(pos, pos);
    phone.removeAttribute('aria-invalid');
  }

  phone.addEventListener('input', remask);
  email.addEventListener('input', () => email.removeAttribute('aria-invalid'));
  // Trocar o país limpa o número: reaproveitar os dígitos com a regra do outro país
  // (tirar o "1" do US, cortar no tamanho) gerava outro número válido, errado.
  country.addEventListener('change', () => {
    phone.placeholder = COUNTRIES[country.value].placeholder;
    if (phone.value) {
      phone.value = '';
      phone.removeAttribute('aria-invalid');
      error.textContent = '';
    }
    phone.focus();
  });

  function fail(input, message) {
    error.textContent = message;
    if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (sending) return;
    const c = country.value;
    const mail = email.value.trim();
    const digits = normalizePhone(phone.value, c);
    if (!isValidEmail(mail)) return fail(email, 'Confira o e-mail. Ele precisa ter o formato nome@dominio.com.');
    if (!isValidPhone(digits, c)) return fail(phone, `Confira o WhatsApp com DDD, por exemplo ${COUNTRIES[c].example}.`);

    sending = true;
    error.textContent = '';
    button.disabled = true;
    button.innerHTML = '<span class="spinner" aria-hidden="true"></span>Enviando…';
    try {
      await onSubmit({ email: mail, whatsapp: `${COUNTRIES[c].ddi}${digits}`, country: c });
      form.innerHTML = '<p class="lead-done"><strong>Recebido!</strong> O diagnóstico completo foi liberado no relatório.</p>';
    } catch {
      error.textContent = 'Não consegui enviar agora. Confira a sua conexão e tente de novo.';
      button.disabled = false;
      button.textContent = 'Tentar de novo';
      sending = false;
    }
  });

  chatRoot.append(li);
  li.scrollIntoView({ block: 'center', behavior: prefersReduced() ? 'auto' : 'smooth' });
  email.focus({ preventScroll: true });
}
