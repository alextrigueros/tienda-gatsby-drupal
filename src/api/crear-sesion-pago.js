/**
 * src/api/crear-sesion-pago.js
 *
 * Crea un PaymentIntent de Stripe para el carrito actual del cliente y devuelve el
 * `client_secret` necesario para que el frontend confirme el pago con Stripe.js. 
 * Si el comprador no tiene todavía un `stripeClientId`
 * pero sí un email, también crea el Customer en Stripe en este mismo paso.
 *
 */
import { obtenerStripe, esIdCliente, esEmailValido } from '../server/stripe';

// Cantidad máxima permitida por línea de carrito (debe coincidir con CarritoContext).
const CANTIDAD_MAXIMA = 300;
// Precio máximo aceptado por unidad, como salvaguarda ante valores absurdos/manipulados.
const PRECIO_MAXIMO = 100000;
// Stripe no permite crear cargos por debajo de 0,50 €.
const IMPORTE_MINIMO_CENTIMOS = 50;

/**
 * Valida la forma del carrito recibido desde el navegador y calcula su importe
 * total en céntimos (Stripe trabaja siempre con la unidad mínima de la moneda).
 *
 * @param carrito - Array de items { cantidad, precio, ... }.
 * @returns El total en céntimos si todo es válido, o un objeto con un mensaje de error legible para el cliente si no lo es.
 */
const calcularTotal = (carrito) => {
  if (!Array.isArray(carrito) || carrito.length === 0) return { error: 'El carrito está vacío' };
  if (carrito.length > 50) return { error: 'El carrito tiene demasiados productos' };

  let totalCentimos = 0;
  for (const item of carrito) {
    const cantidad = Number(item?.cantidad);
    const precio = parseFloat(item?.precio);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > CANTIDAD_MAXIMA) {
      return { error: 'Cantidad no válida en el carrito' };
    }
    if (!Number.isFinite(precio) || precio <= 0 || precio > PRECIO_MAXIMO) {
      return { error: 'Precio no válido en el carrito' };
    }
    //Pasamos a céntimos y redondeamos para evitar problemas de precisión con decimales
    totalCentimos += cantidad * Math.round(precio * 100);
  }
  return { totalCentimos };
};

/**
 * Handler HTTP del endpoint
 *
 * Body esperado (JSON): { carrito: Array, email?: string, nombre?: string, stripeClientId?: string }
 *
 * Respuestas:
 *  - 200 { clientSecret, nuevoStripeClientId } en caso de éxito.
 *  - 400 { error } si los datos recibidos no son válidos.
 *  - 405 { error } si el método HTTP no es POST.
 *  - 500 { error } ante cualquier fallo inesperado (p. ej. la API de Stripe caída).
 *
 * @param req - Objeto de petición HTTP
 * @param res - Objeto de respuesta HTTP
 * @returns Respuesta HTTP con el resultado de la operación
 */
export default async function handler(req, res) {
  // Solo permitimos solicitudes POST, cualquier otro método se rechaza directamente.
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  try {
    const { carrito, email, nombre, stripeClientId } = req.body || {};

    const { totalCentimos, error } = calcularTotal(carrito);
    if (error) return res.status(400).json({ error });
    if (totalCentimos < IMPORTE_MINIMO_CENTIMOS) {
      return res.status(400).json({ error: 'El importe mínimo es 0,50 €' });
    }
    if (stripeClientId && !esIdCliente(stripeClientId)) {
      return res.status(400).json({ error: 'Identificador de cliente no válido' });
    }
    if (email && !esEmailValido(email)) {
      return res.status(400).json({ error: 'Email no válido' });
    }

    const stripe = obtenerStripe();
    let customerId = stripeClientId;

    // Si no nos llega un ID de cliente de Stripe existente pero sí un email (p. ej.
    // compra como invitado con datos de contacto), creamos el Customer ahora mismo
    // para poder asociarle el PaymentIntent y, más adelante, su recibo.
    if (!customerId && email) {
      const customer = await stripe.customers.create({
        email,
        name: typeof nombre === 'string' ? nombre.slice(0, 200) : undefined,
      });
      customerId = customer.id;
    }

    // Creamos el PaymentIntent, representa la intención de cobro por el importe calculado.
    const paymentIntent = await stripe.paymentIntents.create({
      amount: totalCentimos,
      currency: 'eur',
      customer: customerId || undefined,
      receipt_email: email || undefined,
      automatic_payment_methods: { enabled: true },
    });

    res.status(200).json({
      // "Secreto de cliente" que necesita el frontend para confirmar el pago de este PaymentIntent concreto.
      clientSecret: paymentIntent.client_secret,
      // Si hemos creado un Customer nuevo en este paso, se lo devolvemos al frontend
      // para que pueda guardarse en el perfil de usuario de Drupal.
      nuevoStripeClientId: !stripeClientId ? customerId || null : null,
    });
  } catch (error) {
    console.error('Error en Stripe:', error);
    res.status(500).json({ error: 'Hubo un problema al inicializar el pago' });
  }
}
