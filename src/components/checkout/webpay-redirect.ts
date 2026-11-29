/**
 * Envía al comprador a pagar.
 *  - Webpay Plus (`token`): según la documentación de Transbank el navegador debe hacer un POST con el campo `token_ws`
 *    a la URL que devuelve `create` (un GET con ?token_ws= también funciona, pero el POST es el método oficial).
 *  - Mercado Pago (URL absoluta, sin `token`): navegación completa a su página de pago (`init_point`).
 *  - Ruta interna (confirmación): navegación del router.
 */
export function goToPayment(redirect: { url: string; token?: string }, navigate: (url: string) => void) {
  if (!redirect.token) {
    if (/^https?:\/\//i.test(redirect.url)) window.location.assign(redirect.url);
    else navigate(redirect.url);
    return;
  }
  const form = document.createElement("form");
  form.method = "POST";
  form.action = redirect.url;
  form.style.display = "none";
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "token_ws";
  input.value = redirect.token;
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}
