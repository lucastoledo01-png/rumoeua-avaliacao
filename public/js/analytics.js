// Eventos para o Google Tag Manager (ou qualquer leitor de window.dataLayer).
export function track(event, params = {}) {
  (window.dataLayer ||= []).push({ event, ...params });
}
