/**
 * src/pages/index.js
 *
 * Página de portada. A diferencia de los productos y páginas básicas (que
 * se crean dinámicamente en gatsby-node.js), esta ruta la genera Gatsby de forma
 * automática a partir del nombre del archivo.
 *
 * El contenido real de la portada se sigue trayendo de Drupal (el nodo "basic_page"
 * cuyo nid coincide con NID_PORTADA en src/config.js).
 */
import * as React from 'react'
import { useEffect } from 'react'
import { graphql } from 'gatsby'
import Layout from '../components/Layout'
import { GatsbyImage, getImage } from 'gatsby-plugin-image'
import { useTranslation, useI18next } from 'gatsby-plugin-react-i18next'

/**
 * IndexPage
 *
 * @param data - Resultado de la query GraphQL 'query' definida más abajo.
 * @returns Elemento JSX que representa la página de portada.
 */
const IndexPage = ({ data }) => {
  const { t } = useTranslation()
  const { language } = useI18next()

  // Actualizamos el título de la pestaña manualmente, porque el título depende de una traducción i18n resuelta en
  // tiempo de ejecución, no solo de los datos ya traídos por la query.
  useEffect(() => { document.title = t('inicio.tituloDocumento') }, [t])

  const paginas = data?.allNodeBasicPage?.nodes || []

  // Buscamos, entre todas las traducciones del nodo de portada, la que coincide con
  // el idioma activo, si no se encuentra ninguna, usamos la primera disponible como respaldo.
  const pagina = paginas.find(node => {
    if (!node.langcode) return false;
    return node.langcode.substring(0, 2).toLowerCase() === language;
  }) || paginas[0]

  // Si ni siquiera hay una página de respaldo (por ejemplo, el nodo de portada no existe
  // en Drupal), mostramos un mensaje de error en vez de que la página rompa.
  if (!pagina) return <Layout><p>{t('inicio.errorPortada')}</p></Layout>

  // Intentamos cargar la imagen de la portada en el idioma actual, si esa traducción
  // no tiene imagen propia, la "tomamos prestada" de cualquier otra traducción de
  // la portada que sí tenga una, para no dejar la página sin foto.
  let imagen = getImage(pagina?.relationships?.field_imagen_principal1?.localFile)
  if (!imagen) {
    const portadaConImagen = paginas.find(n => n.relationships?.field_imagen_principal1?.localFile);
    if (portadaConImagen) {
      imagen = getImage(portadaConImagen.relationships.field_imagen_principal1.localFile);
    }
  }

  return (
    <Layout>
      <h1>{pagina.title}</h1>
      {imagen && <GatsbyImage image={imagen} alt={pagina.title} />}
      <br /><br /><hr />
      <h2>{pagina.field_contenido}</h2>
    </Layout>
  )
}

// Query GraphQL de la página. El filtro usa el nid "6" fijo porque las queries de
// Gatsby son estáticas (no admiten variables JS): si el nid de la portada cambiara
// en Drupal, habría que actualizarlo aquí Y en NID_PORTADA (src/config.js).
export const query = graphql`
query ($language: String!) {
  locales: allLocale(filter: {language: {eq: $language}}) {
    edges {
      node {
        ns
        data
        language
      }
    }
  }
  allNodeBasicPage(filter: {drupal_internal__nid: {eq: 6}}) {
    nodes {
      id
      langcode
      title
      field_contenido
      field_summary
      path {
        alias
      }
      relationships {
        field_imagen_principal1 {
          localFile {
            childImageSharp {
              gatsbyImageData(width: 800)
            }
          }
        }
      }
    }
  }
}
`
export default IndexPage
