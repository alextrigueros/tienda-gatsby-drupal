/**
 * gatsby-node.js
 * 
 * API de Node de Gatsby: se ejecuta en tiempo de build (nunca en el navegador).
 *
 * Aquí se usa únicamente el hook 'createPages', que Gatsby llama automáticamente
 * una vez que todos los plugins de "fuente de datos" han terminado de cargar su contenido en el store de GraphQL.
 *
 * Su función es crear, de forma dinámica, una página HTML por cada producto y por
 * cada página de contenido que exista en Drupal, usando siempre la misma plantilla
 * de React (src/templates/producto.js o src/templates/pagina.js) pero con datos
 * distintos inyectados a través de 'context'.
 */

const path = require('path');
const { NID_PORTADA, IDIOMAS, IDIOMA_DEFECTO } = require('./src/config');

/**
 * Construye el objeto de contexto de i18n que gatsby-plugin-react-i18next espera encontrar.
 *
 * Se pasa 'routed: true' y 'originalPath' con el alias real que viene de Drupal para
 * que el plugin no intente generar su propia ruta automática y respete en su lugar la URL que ya trae cada nodo desde Drupal.
 *
 * @param langcode - Código de idioma del nodo ('es' | 'en').
 * @param alias - Ruta del nodo tal y como la define Drupal.
 * @returns Objeto de contexto i18n listo para pasar a 'createPage'.
 */
const contextoI18n = (langcode, alias) => ({
  language: langcode,
  languages: IDIOMAS,
  defaultLanguage: IDIOMA_DEFECTO,
  originalPath: alias,
  routed: true,
});

/**
 * Hook de Gatsby 'createPages'.
 *
 * No devuelve nada "útil": su efecto son las llamadas a `createPage`, que son las que
 * realmente registran cada página nueva del sitio.
 *
 * @param actions - Conjunto de acciones de Gatsby, aquí solo usamos createPage.
 * @param graphql - Función para ejecutar una query GraphQL contra los datos ya indexados.
 * @param reporter - Logger de Gatsby.
 * @returns Nada
 */
exports.createPages = async ({ actions, graphql, reporter }) => {
  const { createPage } = actions;

  // Pedimos a GraphQL todos los productos (allNodeFicha) y todas las páginas básicas
  // (allNodeBasicPage) que haya cargado gatsby-source-drupal, en todo los idiomas.
  const result = await graphql(`
    {
      allNodeFicha {
        nodes {
          id
          title
          langcode
          drupal_internal__nid
          path {
            alias
          }
        }
      }
      allNodeBasicPage {
        nodes {
          id
          title
          langcode
          drupal_internal__nid
          path {
            alias
          }
        }
      }
    }
  `);

  // Si la query GraphQL falla, abortamos el build inmediatamente lanzando los errores,
  // así el fallo se ve claramente en consola en vez de generar un sitio a medias.
  if (result.errors) throw result.errors;

  // Páginas de producto:
  // Creamos una página individual para cada producto ("ficha") obtenido de Drupal,
  // usando siempre la misma plantilla (src/templates/producto.js). La plantilla recibe
  // por 'context' el id interno de Gatsby, el nid de Drupal y el idioma, y es ella la
  // que luego hace su propia query GraphQL con esos datos.
  result.data.allNodeFicha.nodes.forEach((producto) => {
    const alias = producto.path && producto.path.alias;
    if (!alias) {
      // Si el producto no tiene alias definido en Drupal, no podemos crear su ruta,
      // avisamos en el log del build pero no detenemos el resto del proceso.
      reporter.warn(`El producto "${producto.title}" (nid ${producto.drupal_internal__nid}) no tiene alias en Drupal y no tendrá página.`);
      return;
    }
    createPage({
      path: alias,
      component: path.resolve(`src/templates/producto.js`),
      context: {
        id: producto.id,
        nid: producto.drupal_internal__nid,
        language: producto.langcode,
        i18n: contextoI18n(producto.langcode, alias),
      },
    });
  });

  // Páginas de contenido (basic_page):
  // Igual que arriba, pero para páginas de contenido genéricas de Drupal. 
  // Se excluye explícitamente el nodo que actúa como portada, porque esa
  // ruta ("/") ya la genera Gatsby automáticamente a partir de src/pages/index.js.
  result.data.allNodeBasicPage.nodes.forEach((pagina) => {
    const alias = pagina.path && pagina.path.alias;
    const esPortada = pagina.drupal_internal__nid === NID_PORTADA;
    if (esPortada) return;
    if (!alias) {
      reporter.warn(`La página "${pagina.title}" (nid ${pagina.drupal_internal__nid}) no tiene alias en Drupal y no tendrá página.`);
      return;
    }
    createPage({
      path: alias,
      component: path.resolve(`src/templates/pagina.js`),
      context: {
        id: pagina.id,
        nid: pagina.drupal_internal__nid,
        language: pagina.langcode,
        i18n: contextoI18n(pagina.langcode, alias),
      },
    });
  });
};
