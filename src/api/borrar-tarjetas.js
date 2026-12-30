/**
 * src/api/borrar-tarjetas.js
 *
 * Borra (desvincula) una tarjeta concreta de un Customer de Stripe, o bien TODAS
 * sus tarjetas guardadas si no se indica un `paymentMethodId` concreto. Se usa desde
 * el perfil del usuario para gestionar sus métodos de pago guardados.
 */
import { obtenerStripe, esIdCliente, esIdMetodoPago } from '../server/stripe';

/**
 * Handler HTTP del endpoint.
 *
 * Body esperado (JSON): { stripeClientId: string, paymentMethodId?: string }
 *
 * Respuestas:
 *  - 200 { message } si se ha borrado la tarjeta indicada, o todas si no se indicó ninguna.
 *  - 400 { error } si stripeClientId o paymentMethodId no tienen un formato válido.
 *  - 403 { error } si la tarjeta indicada no pertenece al cliente indicado.
 *  - 405 { error } si el método HTTP no es POST.
 *  - 500 { error } ante cualquier fallo inesperado.
 *
 * @param req - Objeto de petición HTTP.
 * @param res - Objeto de respuesta HTTP.
 * @returns Respuesta HTTP con el resultado de la operación.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  try {
    const { stripeClientId, paymentMethodId } = req.body || {};

    if (!esIdCliente(stripeClientId)) {
      return res.status(400).json({ error: 'El usuario no tiene un ID de Stripe válido' });
    }

    const stripe = obtenerStripe();

    // Si nos pasan el id de una tarjeta concreta, borramos solo esa.
    if (paymentMethodId) {
      if (!esIdMetodoPago(paymentMethodId)) {
        return res.status(400).json({ error: 'Identificador de tarjeta no válido' });
      }
      // Comprobamos que la tarjeta pertenece de verdad al cliente indicado, para que
      // un stripeClientId cualquiera no pueda borrar tarjetas de otro Customer.
      const tarjeta = await stripe.paymentMethods.retrieve(paymentMethodId);
      if (tarjeta.customer !== stripeClientId) {
        return res.status(403).json({ error: 'La tarjeta no pertenece a este cliente' });
      }
      await stripe.paymentMethods.detach(paymentMethodId);
      return res.status(200).json({ message: 'Tarjeta borrada correctamente' });
    }

    // Si no se indicó ninguna tarjeta en concreto, borramos todas las del cliente.
    const paymentMethods = await stripe.paymentMethods.list({
      customer: stripeClientId,
      type: 'card',
    });

    for (const pm of paymentMethods.data) {
      await stripe.paymentMethods.detach(pm.id);
    }

    res.status(200).json({ message: 'Todas las tarjetas borradas correctamente' });
  } catch (error) {
    console.error('Error al borrar las tarjetas: ', error);
    res.status(500).json({ error: 'Error al borrar las tarjetas' });
  }
}
