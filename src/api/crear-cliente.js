/**
 * src/api/crear-cliente.js
 *
 * Crea un Customer de Stripe para un usuario que acaba de registrarse en Drupal
 * (hasta entonces había comprado, o estaba a punto de comprar, como invitado y
 * por tanto no tenía todavía un `stripeClientId` propio). Si se indica el id del
 * método de pago que acaba de usar (`paymentMethodId`), se lo adjunta al Customer
 * recién creado y se marca como método de pago predeterminado, para que quede
 * guardado de cara a futuras compras.
 */
import { obtenerStripe, esIdMetodoPago, esEmailValido } from '../server/stripe';

/**
 * Handler HTTP del endpoint.
 *
 * Body esperado (JSON): { email: string, nombre?: string, paymentMethodId?: string }
 *
 * Respuestas:
 *  - 200 { stripeClientId } con el id del Customer creado.
 *  - 400 { error } si el email o el paymentMethodId no son válidos.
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
    const { email, nombre, paymentMethodId } = req.body || {};

    if (!esEmailValido(email)) {
      return res.status(400).json({ error: 'Falta un email válido para crear el cliente' });
    }
    if (paymentMethodId && !esIdMetodoPago(paymentMethodId)) {
      return res.status(400).json({ error: 'Identificador de tarjeta no válido' });
    }

    const stripe = obtenerStripe();
    const customer = await stripe.customers.create({
      email,
      name: typeof nombre === 'string' ? nombre.slice(0, 200) : undefined,
    });

    if (paymentMethodId) {
      try {
        // Asociamos la tarjeta recién usada al Customer para que quede disponible
        // en futuras compras, y la marcamos como predeterminada.
        await stripe.paymentMethods.attach(paymentMethodId, { customer: customer.id });
        await stripe.customers.update(customer.id, {
          invoice_settings: { default_payment_method: paymentMethodId },
        });
      } catch (errorAdjuntar) {
        // El Customer ya se ha creado correctamente; si falla solo el adjuntar la
        // tarjeta, no abortamos toda la operación, simplemente lo registramos.
        console.error('Cliente creado, pero no se pudo adjuntar la tarjeta: ', errorAdjuntar);
      }
    }

    res.status(200).json({ stripeClientId: customer.id });
  } catch (error) {
    console.error('Error al crear el cliente de Stripe: ', error);
    res.status(500).json({ error: 'Error interno al crear el cliente' });
  }
}
