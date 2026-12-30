/**
 * gatsby-ssr.js
 * 
 * API de Gatsby que se ejecuta durante el renderizado en servidor.
 *
 * Debe envolver la aplicación exactamente igual que gatsby-browser.js para que el HTML
 * generado en el servidor coincida con el que React genera luego en el navegador.
 * Por eso reexportamos el mismo wrapRootElement.
 */
import { wrapRootElement as envolver } from './src/root-wrapper';

export const wrapRootElement = envolver;
