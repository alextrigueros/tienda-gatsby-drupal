/**
 * src/server/stripe.js
 * 
 * Configuración del cliente de Stripe y validadores básicos, compartidos por todas
 * las funciones de src/api/*.
 *
 * Este archivo vive fuera de src/api, en Gatsby, todo lo que hay dentro de la carpeta src/api se convierte automáticamente
 * en un endpoint HTTP público (por ejemplo, src/api/crear-cliente.js pasa a ser accesible en
 * /api/crear-cliente). Si este archivo estuviera dentro de src/api, también se expondría
 * como ruta pública, lo que no tiene sentido porque no tiene ningún handler HTTP, solo
 * utilidades internas que usan los propios endpoints.
 *
 * Importante: Solo debe ejecutarse en el servidor, nunca en el
 * navegador, ya que usa STRIPE_SECRET_KEY, la clave secreta de Stripe.
 */
import Stripe from 'stripe';

let cliente = null;

/**
 * Devuelve una instancia, del cliente oficial de Stripe, inicializada con
 * la clave secreta definida en la variable de entorno STRIPE_SECRET_KEY.
 *
 * @throws Error, Si STRIPE_SECRET_KEY no está definida en el entorno.
 * @returns Instancia de Stripe lista para usar.
 */
export const obtenerStripe = () => {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('Falta la variable de entorno STRIPE_SECRET_KEY');
  }
  if (!cliente) cliente = new Stripe(process.env.STRIPE_SECRET_KEY);
  return cliente;
};

/**
 * Comprueba que una cadena tiene la forma de un ID de Customer de Stripe (cus_...).
 * Se usa para validar cualquier 'stripeClientId' que llegue del navegador antes de
 * usarlo en una llamada a la API de Stripe.
 *
 * @param id - Valor a comprobar.
 * @returns true si 'id' es una cadena con el formato "cus_<alfanumérico>".
 */
export const esIdCliente = (id) => typeof id === 'string' && /^cus_[A-Za-z0-9]+$/.test(id);

/**
 * Comprueba que una cadena tiene la forma de un ID de PaymentMethod de Stripe (pm_...).
 *
 * @param id - Valor a comprobar.
 * @returns true si 'id' es una cadena con el formato "pm_<alfanumérico>".
 */
export const esIdMetodoPago = (id) => typeof id === 'string' && /^pm_[A-Za-z0-9]+$/.test(id);

/**
 * Validación básica del formato de un email: exige un "algo@algo.algo"
 * y limita la longitud a 254 caracteres. No pretende ser una validación
 * completa, solo descartar entradas inválidas antes de usarlas en llamadas a Stripe.
 *
 * @param email - Valor a comprobar.
 * @returns true si 'email' parece un correo electrónico válido.
 */
export const esEmailValido = (email) =>
  typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
