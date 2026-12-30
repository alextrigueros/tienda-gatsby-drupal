/**
 * src/utils/password.js
 * 
 * Reglas de validación y puntuación de contraseñas, compartidas por el formulario
 * de registro, el checkout (creación de cuenta opcional) y el componente visual
 * <IndicadorPassword> (barra de fuerza de la contraseña).
 */

/**
 * Cuenta cuántos "tipos" de carácter distintos contiene la contraseña, de un
 * máximo de 4: Minúsculas, mayúsculas, dígitos y símbolos (cualquier cosa que no
 * sea letra ni número).
 *
 * @param password - Contraseña a analizar.
 * @returns Número de tipos de carácter presentes (0 a 4).
 */
const contarTiposDeCaracteres = (password) =>
  [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((regla) => regla.test(password)).length;

/**
 * Calcula una puntuación de fuerza de contraseña de 0 a 5:
 *  - +1 punto si tiene 8 o más caracteres de longitud.
 *  - +1 punto por cada tipo de carácter distinto presente (hasta 4).
 * Se usa para pintar la barra de progreso de <IndicadorPassword>.
 *
 * @param password - Contraseña a puntuar.
 * @returns Puntuación entre 0 (muy débil) y 5 (muy fuerte).
 */
export const calcularPuntuacion = (password) =>
  (password.length >= 8 ? 1 : 0) + contarTiposDeCaracteres(password);

/**
 * Determina si una contraseña cumple el requisito mínimo para poder registrarse:
 * al menos 8 caracteres de longitud Y al menos 3 tipos de carácter distintos.
 *
 * @param password - Contraseña a validar.
 * @returns true si la contraseña es lo bastante fuerte como para aceptarla.
 */
export const validarPassword = (password) =>
  password.length >= 8 && contarTiposDeCaracteres(password) >= 3;
