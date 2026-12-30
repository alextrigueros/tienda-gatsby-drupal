/**
 * src/utils/recibo.js
 * 
 * Construcción y envío del recibo de compra por correo electrónico, apoyándose en
 * un Webform de Drupal (id "recibo_compra") configurado para enviar un email al
 * cliente con los datos de su pedido. Gatsby/React no envía correos directamente,
 * simplemente rellena y envía el formulario a Drupal, y es Drupal (con el módulo
 * Webform) quien se encarga de construir y mandar el email real.
 */
import { urlDrupal } from './drupal';
import { parsearPrecio } from './productos';

/**
 * Escapa los caracteres especiales de HTML de un texto para poder insertarlo de
 * forma segura dentro del cuerpo HTML del correo (evita problemas de maquetación
 * y inyección de HTML si el texto contiene '<', '>', comillas, etc.).
 *
 * @param texto - Valor a escapar.
 * @returns Texto escapado que no es capaz de provocar inyección de HTML.
 */
export const escaparHtml = (texto) =>
  String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Calcula el importe total de un carrito sumando (precio × cantidad) de cada línea.
 * Si el precio de un item no es válido, se trata como 0 para no romper la suma.
 *
 * @param carrito - Array de items del carrito ({ nombre, precio, cantidad }).
 * @returns Importe total del carrito.
 */
export const calcularTotal = (carrito) =>
  carrito.reduce((total, item) => total + item.cantidad * (parsearPrecio(item.precio) || 0), 0);

/**
 * Construye las filas HTML (<tr>) de la tabla de artículos del recibo, una por
 * cada línea del carrito, con el nombre del producto, la cantidad y el total de
 * esa línea. El HTML generado se inserta tal cual en el campo 'articulos_comprados'
 * del webform, por eso cada valor dinámico pasa primero por 'escaparHtml'.
 *
 * @param carrito - Array de items del carrito.
 * @returns Fragmento HTML con una fila <tr> por cada producto.
 */
const construirFilas = (carrito) =>
  carrito
    .map((item) => {
      const totalLinea = item.cantidad * (parsearPrecio(item.precio) || 0);
      return `
        <tr style="border-bottom: 1px solid #eeeeee;">
            <td style="padding: 12px; text-align: left;">${escaparHtml(item.nombre)}</td>
            <td style="padding: 12px; text-align: center;">${item.cantidad}</td>
            <td style="padding: 12px; text-align: right;">${totalLinea.toFixed(2)}€</td>
        </tr>`;
    })
    .join('');

/**
 * Envía el recibo de compra al webform "recibo_compra" de Drupal, que es el que
 * realmente genera y manda el correo electrónico al cliente.
 *
 * Comportamiento ante errores, esta función nunca lanza una excepción.
 * El pago con Stripe ya se ha completado en el momento en que se llama a esta
 * función, así que un fallo al enviar el correo (por ejemplo, Drupal caído) no debe
 * bloquear ni deshacer la compra, el error solo se registra en consola.
 *
 * @param carrito - Productos comprados.
 * @param email - Email del cliente al que se enviará el recibo.
 * @param nombre - Nombre del cliente.
 * @param direccion - Dirección de envío { calle, cp, ciudad }.
 * @param csrfToken - Token CSRF si el comprador tiene sesión iniciada, si no se indica (compra como invitado).
 * @returns Nada
 */
export const enviarReciboCompra = async ({ carrito, email, nombre, direccion, csrfToken }) => {
  if (!email) return;
  try {
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken;

    await fetch(urlDrupal('/webform_rest/submit?_format=json'), {
      method: 'POST',
      headers,
      credentials: csrfToken ? 'include' : 'same-origin',
      body: JSON.stringify({
        webform_id: 'recibo_compra',
        email_cliente: email,
        nombre_cliente: nombre,
        articulos_comprados: construirFilas(carrito),
        total_pagado: calcularTotal(carrito).toFixed(2),
        direccion_envio: `${escaparHtml(direccion.calle)} <br> ${escaparHtml(direccion.cp)} - ${escaparHtml(direccion.ciudad)}`,
      }),
    });
  } catch (error) {
    // Un fallo aquí no debe afectar al usuario, la compra ya se ha realizado.
    console.error('Error enviando el correo de recibo a Drupal', error);
  }
};
