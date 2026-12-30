/**
 * src/api/listar-tarjetas.js
 *
 * Devuelve las tarjetas (PaymentMethods de tipo "card") guardadas en Stripe para
 * un Customer dado. Se usa en el perfil del usuario y en el checkout para mostrar
 * sus tarjetas ya guardadas y poder elegir una sin tener que volver a introducirla.
 */
import { obtenerStripe, esIdCliente } from '../server/stripe';

/**
 * Handler HTTP del endpoint.
 *
 * Body esperado (JSON): { stripeClientId?: string }
 *
 * Respuestas:
 *  - 200 { tarjetas: [] } si no se indica stripeClientId (usuario sin cliente de Stripe todavía).
 *  - 200 { tarjetas: PaymentMethod[] } con las tarjetas guardadas del cliente.
 *  - 400 { error } si stripeClientId no tiene un formato válido.
 *  - 405 { error } si el método HTTP no es POST.
 *  - 500 { error } ante cualquier fallo inesperado.
 *
 * @param req - Objeto de petición HTTP.
 * @param res - Objeto de respuesta HTTP.
 * @returns Respuesta HTTP con el listado de tarjetas o un error.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  try {
    const { stripeClientId } = req.body || {};

    if (!stripeClientId) {
      return res.status(200).json({ tarjetas: [] });
    }
    if (!esIdCliente(stripeClientId)) {
      return res.status(400).json({ error: 'Identificador de cliente no válido' });
    }

    const paymentMethods = await obtenerStripe().paymentMethods.list({
      customer: stripeClientId,
      type: 'card',
    });

    res.status(200).json({ tarjetas: paymentMethods.data });
  } catch (error) {
    console.error('Error al listar tarjetas: ', error);
    res.status(500).json({ error: 'Error interno al listar tarjetas' });
  }
}
