/**
 * src/templates/producto.js
 * 
 * Plantilla usada por gatsby-node.js para generar la página de detalle de cada
 * producto ("ficha" en Drupal). Muestra la imagen, el selector de variante (si el
 * producto tiene más de una), el precio de la variante elegida y el botón para
 * añadirla al carrito.
 */
import * as React from 'react'
import { graphql } from 'gatsby'
import Layout from '../components/Layout'
import { GatsbyImage, getImage } from 'gatsby-plugin-image'
import { productWrapper, imageContainer, infoContainer, productPrice, productDesc, cartbutton } from '../components/productTemplate.module.css'
import { useContext, useState, useEffect } from 'react'
import { CarritoContext } from '../context/CarritoContext'
import { useTranslation } from 'gatsby-plugin-react-i18next'
import { detallesVariante as textoVariante } from '../utils/productos'

/**
 * ProductTemplate
 *
 * @param data - Resultado de la query GraphQL.
 * @returns Elemento JSX que representa la página de detalle de un producto.
 */
const ProductTemplate = ({ data }) => {
  const { t } = useTranslation()
  const producto = data.nodeFicha

  // Extraemos las variantes del producto (por ejemplo, distintos colores/capacidades), cada
  // una con su propio precio, imagen y stripeId.
  const variantes = producto.relationships?.field_variantes || [];

  // Índice de la variante actualmente seleccionada en el <select> (0 = la primera).
  const [indiceVariante, setIndiceVariante] = useState(0);

  // Si el usuario navega de un producto a otro (misma plantilla, distinto 'id' de
  // contexto), reiniciamos la selección a la primera variante del nuevo producto.
  useEffect(() => {
    setIndiceVariante(0);
  }, [producto.id]);

  const varianteSeleccionada = variantes[indiceVariante] || null;

  // Intentamos cargar la imagen principal del producto en el idioma actual. Si no
  // existe (por ejemplo, la traducción a este idioma no tiene imagen propia subida en
  // Drupal), buscamos entre sus traducciones hermanas (mismo nid, otros idiomas)
  // la primera que sí tenga imagen, para no dejar la página sin foto.
  let imagenPrincipal = getImage(producto.relationships?.field_imagen_principal?.localFile)
  if (!imagenPrincipal && data.traducciones?.nodes) {
    const hermanaConImagen = data.traducciones.nodes.find(n => n.relationships?.field_imagen_principal?.localFile);
    if (hermanaConImagen) {
      imagenPrincipal = getImage(hermanaConImagen.relationships.field_imagen_principal.localFile);
    }
  }

  // Si la variante seleccionada tiene su propia imagen (por ejemplo, una foto del color
  // concreto elegido), la extraemos también.
  let imagenVariante = getImage(varianteSeleccionada?.relationships?.field_imagen_variante?.localFile);

  // La imagen de la variante tiene prioridad sobre la imagen general del producto.
  const imagenMostrar = imagenVariante || imagenPrincipal;

  const { agregarAlCarrito } = useContext(CarritoContext)

  return (
    // Pasamos las traducciones de Drupal de este producto al Layout, para que el
    // Header pueda construir correctamente los enlaces de cambio de idioma.
    <Layout traducciones={data.traducciones?.nodes}>
      <div className={productWrapper}>
        <div className={imageContainer}>
          {imagenMostrar ? <GatsbyImage image={imagenMostrar} alt={producto.title} /> : <p>{t('producto.imagenNoDisponible')}</p>}
        </div>
        <div className={infoContainer}>
          <h1>{producto.title}</h1>
          {/* Si el producto tiene variantes, mostramos el selector para elegir entre ellas */}
          {variantes.length > 0 && (
            <div>
              <select
                aria-label={t('producto.elegirVariante')}
                value={indiceVariante}
                onChange={(e) => setIndiceVariante(Number(e.target.value))}
              >
                {variantes.map((variante, index) => (
                  <option key={index} value={index}>
                    {textoVariante(variante)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Mostramos el precio de la variante elegida y el botón de añadir al carrito */}
          {varianteSeleccionada && (
            <>
              <p className={productPrice}>{t('producto.precio')} {varianteSeleccionada.field_precio}€</p>

              <button className={cartbutton} onClick={(e) => {
                e.preventDefault();

                // Montamos el nombre a mostrar en el carrito, si la variante
                // aporta detalles (color/almacenamiento), los añadimos tras un guion;
                // si no, usamos solo el título del producto.
                const detalles = textoVariante(varianteSeleccionada);
                const nombreLimpio = detalles ? `${producto.title} - ${detalles}` : producto.title;

                agregarAlCarrito({
                  nombre: nombreLimpio,
                  precio: varianteSeleccionada.field_precio,
                  cantidad: 1,
                  stripeId: varianteSeleccionada.field_stripe_id
                });
              }}>
                {t('producto.añadirAlCarrito')}
              </button>
            </>
          )}
          <h3>{t('producto.descripcion')}</h3>
          <div><p className={productDesc}>{producto.field_descripcion}</p></div>
        </div>
      </div>
    </Layout>
  )
}

// Query GraphQL, $id, $language y $nid vienen del 'context' definido
// en gatsby-node.js al crear esta página para un producto concreto.
export const query = graphql`
  query ($id: String, $language: String!, $nid: Int) {
  locales: allLocale(filter: {language: {eq: $language}}) {
    edges {
      node {
        ns
        data
        language
      }
    }
  }
  nodeFicha(id: {eq: $id}) {
    id
    title
    field_descripcion
    relationships {
      field_imagen_principal {
        localFile {
          childImageSharp {
            gatsbyImageData(width: 800)
          }
        }
      }
      field_variantes {
          field_stripe_id
          field_precio
          field_color
          field_almacenamiento
          relationships {
            field_imagen_variante {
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
  traducciones: allNodeFicha(filter: {drupal_internal__nid: {eq: $nid}}) {
    nodes {
      langcode
      path {
        alias
      }
      relationships {
        field_imagen_principal {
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

/**
 * Head
 * Define el <title> de la pestaña del navegador usando la API Head de Gatsby, en
 * lugar de modificar 'document.title' manualmente durante el render.
 *
 * @param data - Mismo resultado de la query de arriba.
 * @returns Elemento JSX que representa el <title> de la página.
 */
export const Head = ({ data }) => <title>{data.nodeFicha.title}</title>

export default ProductTemplate
