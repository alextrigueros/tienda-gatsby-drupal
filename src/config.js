/**
 * src/config.js
 *
 * Configuración central del proyecto: Constantes compartidas entre el código que
 * corre en Node (gatsby-node.js, gatsby-config.js, src/api/*, src/server/*) y el
 * código que corre en el navegador (componentes, páginas, context...).
 *
 */

// URL base de Drupal (sin barra final), definida en las variables de entorno
// .env.development / .env.production como GATSBY_DRUPAL_URL.
// El .replace() quita cualquier barra "/" sobrante al final para evitar URLs con "//".
const DRUPAL_URL = (process.env.GATSBY_DRUPAL_URL).replace(/\/+$/, '');

module.exports = {
  // URL base de la API de Drupal, usada por gatsby-source-drupal y por src/utils/drupal.js.
  DRUPAL_URL,

  // ID (nid) del nodo de Drupal que actúa como página de portada ("/"). Si se cambia
  // este valor en Drupal, hay que actualizarlo también aquí Y en la query GraphQL de
  // src/pages/index.js, ya que las queries de Gatsby no admiten variables JavaScript
  NID_PORTADA: 6,

  // Idiomas habilitados en el sitio, en el mismo orden que se usa en gatsby-config.js.
  IDIOMAS: ['es', 'en'],

  // Idioma que se sirve cuando no hay prefijo de idioma en la URL.
  IDIOMA_DEFECTO: 'es',
};
