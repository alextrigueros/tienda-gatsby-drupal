/**
 * gatsby-browser.js
 * 
 * API de Gatsby que se ejecuta solo en el navegador (cliente).
 *
 * Aquí únicamente reexportamos 'wrapRootElement' desde src/root-wrapper.js. Gatsby
 * busca automáticamente una función con este nombre exportada desde este archivo y,
 * si existe, la usa para envolver toda la aplicación React con los Providers que
 * definamos (en este caso, el contexto de autenticación y el del carrito).
 */
import { wrapRootElement as envolver } from './src/root-wrapper';

// wrapRootElement es una API especial de Gatsby que envuelve el árbol de React completo
// antes de pintarlo en el navegador, y se mantiene activa durante toda la navegación entre páginas.
export const wrapRootElement = envolver;
