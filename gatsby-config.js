/**
 * gatsby-config.js
 * 
 * Fichero de configuración principal de Gatsby.
 *
 * El plugin más importante es "gatsby-source-drupal", que se conecta a la API JSON:API de Drupal y "descarga" todo su contenido
 * (productos, páginas, imágenes...) para luego consultarlo con GraphQL desde gatsby-node.js y desde los componentes de React.
 */

// Cargamos las variables de entorno. Gatsby ya hace esto automáticamente para los ficheros gatsby-*.js,
// pero lo forzamos aquí con un require explícito para no depender de ese comportamiento.
try {
  require('dotenv').config({ path: `.env.${process.env.NODE_ENV || 'development'}` });
} catch (error) {
  // Si falla, simplemente seguimos
}

// Importamos constantes compartidas entre Node y el navegador.
const { DRUPAL_URL, IDIOMAS, IDIOMA_DEFECTO } = require('./src/config');

// Solo para desarrollo local con ddev, que usa un certificado TLS autofirmado.
// Esto desactiva la validación del certificado HTTPS a nivel de todo el proceso Node.
// Nunca debe activarse en producción, ya que anula la seguridad de la peticiones HTTPS.
if (process.env.DRUPAL_ALLOW_INSECURE_TLS === 'true') {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

// Credenciales de la API de Drupal (usuario con permiso de lectura de JSON:API).
// Si no se han definido DRUPAL_USER / DRUPAL_PASSWORD en el .env, se envía un objeto
// vacío y gatsby-source-drupal hará las peticiones sin autenticación básica.
const credencialesDrupal =
  process.env.DRUPAL_USER && process.env.DRUPAL_PASSWORD
    ? { basicAuth: { username: process.env.DRUPAL_USER, password: process.env.DRUPAL_PASSWORD } }
    : {};

// Si el backend de Drupal se expone a través de un túnel ngrok, este añade una pantalla
// de aviso intermedia en la primera petición de cada "visitante" (incluido Gatsby). Esta
// cabecera le indica a ngrok que se la salte y devuelva directamente el JSON de Drupal.
const cabecerasNgrok = DRUPAL_URL.includes('ngrok') ? { headers: { 'ngrok-skip-browser-warning': 'true' } } : {};

module.exports = {
  siteMetadata: {
    title: 'Mi Tienda de Tecnología',
  },
  plugins: [
    'gatsby-plugin-image',
    'gatsby-plugin-sharp',
    'gatsby-transformer-sharp',
    {
      resolve: `gatsby-source-filesystem`,
      options: { name: `images`, path: `${__dirname}/src/images` },
    },
    {
      // Fuente de los ficheros de traducción (JSON) que usa gatsby-plugin-react-i18next.
      resolve: `gatsby-source-filesystem`,
      options: { path: `${__dirname}/locales`, name: `locale` },
    },
    {
      resolve: `gatsby-plugin-react-i18next`,
      options: {
        localeJsonSourceName: `locale`,
        languages: IDIOMAS,
        defaultLanguage: IDIOMA_DEFECTO,
        siteUrl: process.env.SITE_URL || `http://localhost:8000/`,
        i18nextOptions: { interpolation: { escapeValue: false } },
      },
    },
    `gatsby-plugin-react-helmet`,
    {
      resolve: `gatsby-source-drupal`,
      options: {
        baseUrl: `${DRUPAL_URL}/`,
        apiBase: `jsonapi`,
        ...credencialesDrupal,
        languageConfig: {
          defaultLanguage: IDIOMA_DEFECTO,
          enabledLanguages: IDIOMAS,
          translatableEntities: [
            `node--ficha`,
            `node--basic_page`,
            `paragraph--varianteproducto1`,
            `taxonomy_term--categorias`,
          ],
          nonTranslatableEntities: [`file--file`],
        },
        ...cabecerasNgrok,
      },
    },
  ],
};
