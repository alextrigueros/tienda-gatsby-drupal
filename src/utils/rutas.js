/**
 * src/utils/rutas.js
 * 
 * Ayuda para construir rutas internas del sitio que respeten el idioma activo,
 * de forma consistente los prefijos de gatsby-plugin-react-i18next
 * (el idioma por defecto se sirve sin prefijo, el resto de idiomas con /xx/ delante).
 */
import { IDIOMA_DEFECTO } from '../config';

/**
 * Añade el prefijo de idioma a una ruta interna, salvo que el idioma sea el que
 * se sirve por defecto (que no lleva prefijo en la URL).
 *
 * Ejemplos:
 *   rutaIdioma('/exito', 'en') -> '/en/exito'
 *   rutaIdioma('/exito', 'es') -> '/exito'   (es es el idioma por defecto)
 *
 * @param ruta - Ruta interna sin prefijo de idioma, debe empezar por '/'.
 * @param idioma - Código de idioma actual ('es' | 'en').
 * @returns Ruta con el prefijo de idioma añadido cuando corresponde.
 */
export const rutaIdioma = (ruta, idioma) => {
  if (!idioma || idioma === IDIOMA_DEFECTO) return ruta;
  return ruta === '/' ? `/${idioma}/` : `/${idioma}${ruta}`;
};
