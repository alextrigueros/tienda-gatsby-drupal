/**
 * src/pages/tienda.js
 *
 * Página de tienda, lista de productos con búsqueda, filtros, ordenación y paginación.
 *
 * Todo el estado de filtros/orden/página se refleja en la URL, para que los
 * resultados de una búsqueda se puedan compartir con un enlace y para que
 * el botón "atrás" del navegador funcione de forma intuitiva. El filtrado y
 * ordenación de productos se hace enteramente en el navegador (no en Drupal ni en
 * GraphQL), la query solo trae todos los productos una vez en tiempo de build, y
 * luego el propio componente filtra/ordena ese array en memoria según los filtros activos.
 */
import * as React from 'react'
import { useState, useEffect, useMemo } from 'react'
import ProductGrid from '../components/ProductGrid'
import Layout from '../components/Layout'
import FiltroDesplegable from '../components/FiltroDesplegable'
import Paginacion from '../components/Paginacion'
import { graphql } from 'gatsby'
import {
  searchContainer, searchInput, xButton, ordenContainer, ordenLabel, selectOrden,
  tiendaLayout, barraFiltros, columnaProductos, filtrosCabeceraGeneral, filtroOpcion, limpiarFiltros,
  rangoPrecioContenedor, rangoPrecioValores, rangoPrecioPista, rangoPrecioRelleno, rangoPrecioInput
} from '../components/tienda.module.css'
import { useTranslation, useI18next } from 'gatsby-plugin-react-i18next'
import { precioDesde } from '../utils/productos'

// Número de productos mostrados por página en el grid.
const PRODUCTOS_POR_PAGINA = 9

/**
 * Estado inicial de los filtros.
 */
const FILTROS_INICIALES = {
  buscar: '',
  orden: '',
  color: [],
  almacenamiento: [],
  categoria: [],
  marca: [],
  precioMin: null,
  precioMax: null,
  pagina: 1
}

// Claves de filtros que se representan como listas de valores (checkboxes múltiples).
const CLAVES_LISTA = ['color', 'almacenamiento', 'categoria', 'marca']

/**
 * Reconstruye el objeto de filtros a partir de la URL
 *
 * @returns Objeto de filtros con la misma forma que FILTROS_INICIALES.
 */
const leerFiltrosDeUrl = () => {
  const params = new URLSearchParams(window.location.search)
  // Lee un parámetro de lista separado por comas, por ejemplo "Blanco,Negro" -> ['Blanco', 'Negro'].
  const lista = (clave) => {
    const valor = params.get(clave)
    return valor ? valor.split(',') : []
  }
  // Lee un parámetro numérico, devolviendo null si no es un número válido.
  const numero = (clave) => {
    const valor = parseFloat(params.get(clave))
    return Number.isFinite(valor) ? valor : null
  }
  const pagina = parseInt(params.get('pagina'), 10)

  return {
    buscar: params.get('buscar') || '',
    orden: params.get('orden') || '',
    color: lista('color'),
    almacenamiento: lista('almacenamiento'),
    categoria: lista('categoria'),
    marca: lista('marca'),
    precioMin: numero('precioMin'),
    precioMax: numero('precioMax'),
    pagina: pagina >= 1 ? pagina : 1
  }
}

/**
 * Refleja el estado actual de filtros en la URL, sin recargar la página.
 *
 * @param filtros - Estado de filtros actual (misma forma que FILTROS_INICIALES).
 * @returns Nada
 */
const escribirFiltrosEnUrl = (filtros) => {
  const params = new URLSearchParams(window.location.search)
  // Pone o quita un parámetro de la URL según si 'valor' es "verdadero" (no vacío).
  const poner = (clave, valor) => {
    if (valor) { params.set(clave, valor) } else { params.delete(clave) }
  }

  poner('buscar', filtros.buscar)
  poner('orden', filtros.orden)
  CLAVES_LISTA.forEach((clave) => poner(clave, filtros[clave].join(',')))
  poner('precioMin', filtros.precioMin !== null ? String(filtros.precioMin) : '')
  poner('precioMax', filtros.precioMax !== null ? String(filtros.precioMax) : '')
  poner('pagina', filtros.pagina > 1 ? String(filtros.pagina) : '')

  const texto = params.toString()
  window.history.replaceState({}, '', texto ? `${window.location.pathname}?${texto}` : window.location.pathname)
}

/**
 * Extrae el id interno de Drupal de una referencia a un término de taxonomía, como string
 * (para poder compararlo fácilmente con los valores que llegan de la URL, que siempre son texto).
 *
 * @param campo - Campo de referencia, por ejemplo node.field_categoria.
 * @returns El id como string, o null si el campo no tiene valor.
 */
const obtenerIdTaxonomia = (campo) => {
  const id = campo?.drupal_internal__target_id
  return (id !== undefined && id !== null) ? String(id) : null
}

/**
 * TiendaPage
 *
 * @param data - Resultado de la query GraphQL definida al final del archivo,
 * todos los productos, categorías y marcas (de todos los idiomas).
 * @returns Elemento JSX de la página de tienda, con búsqueda, filtros, ordenación y paginación.
 */
const TiendaPage = ({ data }) => {
  const { t } = useTranslation()
  const { language } = useI18next()

  // Todos los filtros (búsqueda, orden, checkboxes, rango de precio, página) viven
  // juntos en un único objeto de estado, para poder actualizarlos y sincronizarlos
  // con la URL de forma consistente desde una sola función.
  const [filtros, setFiltros] = useState(FILTROS_INICIALES)

  // Al montar la página, sustituimos el estado inicial "vacío" por los filtros reales leídos de la URL.
  useEffect(() => {
    setFiltros(leerFiltrosDeUrl())
  }, [])

  /**
   * Aplica cambios parciales al estado de filtros, y sincroniza la URL.
   * Por defecto, cualquier cambio de filtro vuelve a la página 1, salvo que se
   * indique 'reiniciarPagina: false' (lo usa 'irAPagina', que si quiere cambiar de página).
   *
   * @param cambios - Campos del objeto de filtros a sobrescribir.
   * @param reiniciarPagina=true - Si debe volver a la página 1.
   * @returns Nada
   */
  const actualizar = (cambios, { reiniciarPagina = true } = {}) => {
    const siguiente = { ...filtros, ...cambios, ...(reiniciarPagina ? { pagina: 1 } : {}) }
    setFiltros(siguiente)
    escribirFiltrosEnUrl(siguiente)
  }

  /**
   * Marca o desmarca una opción dentro de un filtro de tipo lista, si ya estaba
   * seleccionada la quita, si no estaba la añade.
   *
   * @param clave - Nombre del filtro ('color' | 'almacenamiento' | 'categoria' | 'marca').
   * @param valor - Valor a alternar dentro de esa lista.
   * @returns Nada
   */
  const alternar = (clave, valor) => {
    const actuales = filtros[clave]
    actualizar({ [clave]: actuales.includes(valor) ? actuales.filter((v) => v !== valor) : [...actuales, valor] })
  }

  /**
   * Comparador de productos por precio.
   * Los productos sin precio válido se van al final,
   * sea cual sea el sentido del orden.
   *
   * @param a - Primer producto a comparar.
   * @param b - Segundo producto a comparar.
   * @param ascendente - true para orden ascendente, false para descendente.
   * @returns Negativo si a < b, positivo si a > b, 0 si son iguales.
   */
  const compararPorPrecio = (a, b, ascendente) => {
    const pa = precioDesde(a)
    const pb = precioDesde(b)
    if (pa === null && pb === null) return 0
    if (pa === null) return 1
    if (pb === null) return -1
    return ascendente ? pa - pb : pb - pa
  }

  /**
   * Comparador de productos por nombre, respetando las reglas de
   * ordenación alfabética del idioma actual.
   *
   * @param a - Primer producto a comparar.
   * @param b - Segundo producto a comparar.
   * @param ascendente - true para A-Z, false para Z-A.
   * @returns Resultado de comparación.
   */
  const compararPorNombre = (a, b, ascendente) => {
    const resultado = a.title.localeCompare(b.title, language)
    // Si es descendente, invertimos el resultado multiplicando por -1
    return ascendente ? resultado : -resultado
  }

  const { buscar, orden, color, almacenamiento, categoria, marca, precioMin, precioMax, pagina } = filtros
  const todosLosProductos = data.allNodeFicha.nodes

  // Nos quedamos solo con los productos donde la traducción coincide con el idioma activo.
  const productosDelIdioma = useMemo(
    () => todosLosProductos.filter((node) => node.langcode === language),
    [todosLosProductos, language]
  )

  // Límites reales de precio del catálogo, usados como extremos del slider de precio.
  const preciosCatalogo = productosDelIdioma.map(precioDesde).filter((p) => p !== null)
  const precioMinimoCatalogo = preciosCatalogo.length > 0 ? Math.floor(Math.min(...preciosCatalogo)) : 0
  const precioMaximoCatalogo = preciosCatalogo.length > 0 ? Math.ceil(Math.max(...preciosCatalogo)) : 0

  // Mientras el usuario no haya tocado el slider, usamos los límites reales del catálogo como valores.
  const precioMinEfectivo = precioMin ?? precioMinimoCatalogo
  const precioMaxEfectivo = precioMax ?? precioMaximoCatalogo
  const filtroPrecioActivo = precioMinEfectivo > precioMinimoCatalogo || precioMaxEfectivo < precioMaximoCatalogo

  /**
   * Maneja el cambio del slider del precio mínimo, evita que el mínimo
   * supere al máximo actual, y si el usuario lo devuelve al extremo
   * izquierdo del catálogo, se guarda como null (equivalente a "sin filtrar").
   * @param valor - Nuevo valor de precio mínimo.
   * @returns Nada
   */
  const manejarCambioPrecioMin = (valor) => {
    const nuevo = Math.min(Number(valor), precioMaxEfectivo)
    actualizar({ precioMin: nuevo <= precioMinimoCatalogo ? null : nuevo })
  }

  /**
   * Igual que 'manejarCambioPrecioMin' pero para el extremo derecho del slider (precio máximo).
   * @param valor - Nuevo valor de precio máximo.
   * @returns Nada
   */
  const manejarCambioPrecioMax = (valor) => {
    const nuevo = Math.max(Number(valor), precioMinEfectivo)
    actualizar({ precioMax: nuevo >= precioMaximoCatalogo ? null : nuevo })
  }

  /**
   * Quita todos los filtros de categoría/color/almacenamiento/marca/precio de una
   * vez (deja intactos la búsqueda de texto y el orden elegido, que no son "filtros" en el mismo sentido).
   * @returns Nada
   */
  const limpiarTodosLosFiltros = () => {
    actualizar({ color: [], almacenamiento: [], categoria: [], marca: [], precioMin: null, precioMax: null })
  }

  // Lista final de productos tras aplicar búsqueda de texto, todos los filtros y
  // el orden elegido. Se recalcula con useMemo solo cuando cambia alguna de sus
  // dependencias, para no repetir todo el trabajo de filtrado/ordenación en cada
  // render que no tenga relación con los filtros (por ejemplo, al abrir/cerrar un FiltroDesplegable).
  const productosOrdenados = useMemo(() => {
    const filtrados = productosDelIdioma.map((node) => {
      // Si la traducción actual de este producto no tiene imagen propia (por ejemplo, en
      // inglés no se subió foto), buscamos su "hermano" en otro idioma (mismo nid)
      // que sí tenga imagen, y se la "prestamos" para no mostrar la tarjeta sin foto.
      if (!node.relationships?.field_imagen_principal?.localFile) {
        const hermanoConImagen = todosLosProductos.find(
          (n) => n.drupal_internal__nid === node.drupal_internal__nid && n.relationships?.field_imagen_principal?.localFile
        )
        if (hermanoConImagen) return { ...node, relationships: hermanoConImagen.relationships }
      }
      return node
    }).filter((node) => node.title.toLowerCase().includes(buscar.toLowerCase()))
      .filter((node) => {
        if (!filtroPrecioActivo) return true
        const precio = precioDesde(node)
        if (precio === null) return false
        return precio >= precioMinEfectivo && precio <= precioMaxEfectivo
      })
      // Un producto pasa el filtro de color/almacenamiento si tiene al menos una
      // variante que cumpla, a la vez, el color Y el almacenamiento marcados.
      .filter((node) => {
        if (color.length === 0 && almacenamiento.length === 0) return true
        const variantesNodo = node.relationships?.field_variantes || []
        return variantesNodo.some((v) =>
          (color.length === 0 || color.includes(v.field_color)) &&
          (almacenamiento.length === 0 || almacenamiento.includes(v.field_almacenamiento))
        )
      })
      // Si hay categorías o marcas marcadas, el producto debe pertenecer a alguna de ellas.
      .filter((node) => categoria.length === 0 || categoria.includes(obtenerIdTaxonomia(node.field_categoria)))
      .filter((node) => marca.length === 0 || marca.includes(obtenerIdTaxonomia(node.field_marca)))

    return [...filtrados].sort((a, b) => {
      switch (orden) {
        case 'precio-asc': return compararPorPrecio(a, b, true)
        case 'precio-desc': return compararPorPrecio(a, b, false)
        case 'nombre-asc': return compararPorNombre(a, b, true)
        case 'nombre-desc': return compararPorNombre(a, b, false)
        default: return 0
      }
    })
  }, [productosDelIdioma, todosLosProductos, buscar, orden, color, almacenamiento, categoria, marca, filtroPrecioActivo, precioMinEfectivo, precioMaxEfectivo, language])

  // Lista de colores disponibles para filtrar, todos los colores distintos que
  // aparecen en alguna variante de algún producto del idioma actual, ordenados
  // alfabéticamente según el idioma.
  const coloresDisponibles = [...new Set(
    productosDelIdioma.flatMap((p) => (p.relationships?.field_variantes || []).map((v) => v.field_color).filter(Boolean))
  )].sort((a, b) => a.localeCompare(b, language))

  // Igual que coloresDisponibles, pero para los distintos valores de almacenamiento
  // (con orden "numérico" para que 128GB vaya antes que 1TB en vez de ordenarse como texto).
  const almacenamientosDisponibles = [...new Set(
    productosDelIdioma.flatMap((p) => (p.relationships?.field_variantes || []).map((v) => v.field_almacenamiento).filter(Boolean))
  )].sort((a, b) => a.localeCompare(b, language, { numeric: true }))

  /**
   * Si por algún motivo falta la traducción en el idioma actual, se usa el nombre
   * que haya en cualquier otro idioma como respaldo, en vez de dejar el filtro sin etiqueta.
   *
   * @param terminos - Nodos de taxonomía.
   * @returns Nombres a mostrar.
   */
  const nombresDeTerminos = (terminos) => {
    const nombres = {}
    terminos.forEach((termino) => {
      const id = String(termino.drupal_internal__tid)
      if (!nombres[id] || termino.langcode === language) nombres[id] = termino.name
    })
    return nombres
  }

  /**
   * Calcula las opciones disponibles para un filtro de taxonomía (categoría o
   * marca), solo se ofrecen las que de verdad tienen al menos un producto en el
   * idioma actual (no tiene sentido mostrar un filtro de una categoría vacía).
   *
   * @param terminos - Nodos de taxonomía de ese vocabulario (todos los idiomas).
   * @param campo - Nombre del campo del producto que referencia esta taxonomía ('field_categoria' | 'field_marca').
   * @returns Opciones ordenadas alfabéticamente por nombre.
   */
  const opcionesDisponibles = (terminos, campo) => {
    const nombres = nombresDeTerminos(terminos)
    return [...new Set(productosDelIdioma.map((p) => obtenerIdTaxonomia(p[campo])).filter(Boolean))]
      .filter((id) => nombres[id])
      .map((id) => ({ id, nombre: nombres[id] }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, language))
  }

  const categoriasDisponibles = opcionesDisponibles(data.allTaxonomyTermCategorias.nodes, 'field_categoria')
  const marcasDisponibles = opcionesDisponibles(data.allTaxonomyTermMarcas.nodes, 'field_marca')

  // Paginación, se corta la lista ya filtrada y ordenada en bloques de
  // PRODUCTOS_POR_PAGINA. Si el número de página que venía en la URL es mayor que
  // el total de páginas disponibles (por ejemplo tras cambiar un filtro que reduce los
  // resultados), se va a la última página disponible en vez de mostrar una vacía.
  const totalPaginas = Math.max(1, Math.ceil(productosOrdenados.length / PRODUCTOS_POR_PAGINA))
  const paginaActual = Math.min(pagina, totalPaginas)
  const productosPagina = productosOrdenados.slice((paginaActual - 1) * PRODUCTOS_POR_PAGINA, paginaActual * PRODUCTOS_POR_PAGINA)

  /**
   * Cambia de página (sin reiniciar el resto de filtros) y desplaza la vista hacia
   * arriba suavemente, para que el usuario vea los primeros productos de la nueva página.
   * @param numero - Número de página de destino.
   * @returns Nada
   */
  const irAPagina = (numero) => {
    actualizar({ pagina: numero }, { reiniciarPagina: false })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const subtitulo = buscar ? t('tienda.resultadosPara') + buscar : t('tienda.todosLosProductos')

  // Actualizamos el título de la pestaña del navegador cada vez que cambia el texto buscado.
  useEffect(() => {
    document.title = buscar ? `${t('tienda.buscando')}${buscar}` : t('tienda.tituloDocumento')
  }, [buscar, t])

  return (
    <Layout>
      <h1>{t('tienda.catalogo')}</h1>
      <div className={searchContainer}>
        <input type="text" placeholder={t('tienda.buscarProducto')} value={buscar} onChange={(e) => actualizar({ buscar: e.target.value })} className={searchInput} />
        <button onClick={() => actualizar({ buscar: '' })} className={xButton} aria-label={t('tienda.limpiarBusqueda')}>⨉</button>
      </div>
      <div className={tiendaLayout}>
        <aside className={barraFiltros}>
          <div className={filtrosCabeceraGeneral}>
            <h3>{t('tienda.filtros')}</h3>
            {/* El botón de "limpiar filtros" solo aparece si hay al menos un filtro activo */}
            {(marca.length > 0 || categoria.length > 0 || color.length > 0 || almacenamiento.length > 0 || filtroPrecioActivo) && (
              <button type="button" className={limpiarFiltros} onClick={limpiarTodosLosFiltros}>
                {t('tienda.limpiarFiltros')}
              </button>
            )}
          </div>

          {/* Slider de precio, solo tiene sentido mostrarlo si hay un rango real */}
          {precioMaximoCatalogo > precioMinimoCatalogo && (
            <FiltroDesplegable titulo={t('tienda.filtrarPrecio')}>
              <div className={rangoPrecioContenedor}>
                <div className={rangoPrecioValores}>
                  <span>{precioMinEfectivo}€</span>
                  <span>{precioMaxEfectivo}€</span>
                </div>
                <div className={rangoPrecioPista}>
                  {/* Barra de relleno entre los dos extremos seleccionados, calculada como porcentaje del rango total del catálogo */}
                  <div
                    className={rangoPrecioRelleno}
                    style={{
                      left: `${((precioMinEfectivo - precioMinimoCatalogo) / (precioMaximoCatalogo - precioMinimoCatalogo)) * 100}%`,
                      right: `${100 - ((precioMaxEfectivo - precioMinimoCatalogo) / (precioMaximoCatalogo - precioMinimoCatalogo)) * 100}%`
                    }}
                  />
                  {/* Dos inputs type="range" superpuestos con CSS, uno controla el mínimo, otro el máximo */}
                  <input
                    type="range"
                    min={precioMinimoCatalogo}
                    max={precioMaximoCatalogo}
                    value={precioMinEfectivo}
                    onChange={(e) => manejarCambioPrecioMin(e.target.value)}
                    className={rangoPrecioInput}
                  />
                  <input
                    type="range"
                    min={precioMinimoCatalogo}
                    max={precioMaximoCatalogo}
                    value={precioMaxEfectivo}
                    onChange={(e) => manejarCambioPrecioMax(e.target.value)}
                    className={rangoPrecioInput}
                  />
                </div>
              </div>
            </FiltroDesplegable>
          )}
          
          {categoriasDisponibles.length > 0 && (
            <FiltroDesplegable titulo={t('tienda.filtrarCategoria')}>
              {categoriasDisponibles.map(cat => (
                <label key={cat.id} className={filtroOpcion}>
                  <input
                    type="checkbox"
                    checked={categoria.includes(cat.id)}
                    onChange={() => alternar('categoria', cat.id)}
                  />
                  {cat.nombre}
                </label>
              ))}
            </FiltroDesplegable>
          )}

          {marcasDisponibles.length > 0 && (
            <FiltroDesplegable titulo={t('tienda.filtrarMarca')}>
              {marcasDisponibles.map(m => (
                <label key={m.id} className={filtroOpcion}>
                  <input
                    type="checkbox"
                    checked={marca.includes(m.id)}
                    onChange={() => alternar('marca', m.id)}
                  />
                  {m.nombre}
                </label>
              ))}
            </FiltroDesplegable>
          )}

          {coloresDisponibles.length > 0 && (
            <FiltroDesplegable titulo={t('tienda.filtrarColor')}>
              {coloresDisponibles.map(c => (
                <label key={c} className={filtroOpcion}>
                  <input
                    type="checkbox"
                    checked={color.includes(c)}
                    onChange={() => alternar('color', c)}
                  />
                  {c}
                </label>
              ))}
            </FiltroDesplegable>
          )}

          {almacenamientosDisponibles.length > 0 && (
            <FiltroDesplegable titulo={t('tienda.filtrarAlmacenamiento')}>
              {almacenamientosDisponibles.map(valor => (
                <label key={valor} className={filtroOpcion}>
                  <input
                    type="checkbox"
                    checked={almacenamiento.includes(valor)}
                    onChange={() => alternar('almacenamiento', valor)}
                  />
                  {valor}
                </label>
              ))}
            </FiltroDesplegable>
          )}
        </aside>

        <div className={columnaProductos}>
          <div className={ordenContainer}>
            <label htmlFor="orden" className={ordenLabel}>{t('tienda.ordenarPor')}:</label>
            <select id="orden" value={orden} onChange={(e) => actualizar({ orden: e.target.value })} className={selectOrden}>
              <option value="">{t('tienda.ordenRelevancia')}</option>
              <option value="precio-asc">{t('tienda.ordenPrecioAsc')}</option>
              <option value="precio-desc">{t('tienda.ordenPrecioDesc')}</option>
              <option value="nombre-asc">{t('tienda.ordenNombreAsc')}</option>
              <option value="nombre-desc">{t('tienda.ordenNombreDesc')}</option>
            </select>
          </div>
          <h3>{subtitulo}</h3>
          <ProductGrid products={productosPagina} />
          <Paginacion paginaActual={paginaActual} totalPaginas={totalPaginas} onCambiar={irAPagina} />
        </div>
      </div>
    </Layout>
  )
}

// Query que trae, de una sola vez y en tiempo de build, todos los productos (de
// todos los idiomas) junto con sus categorías y marcas y los idiomas.
export const query = graphql`
  query ($language: String!) {
    locales: allLocale(filter: { language: { eq: $language } }) {
      edges {
        node {
          ns
          data
          language
        }
      }
    }
    allTaxonomyTermCategorias {
      nodes {
        drupal_internal__tid
        langcode
        name
      }
    }
    allTaxonomyTermMarcas {
      nodes {
        drupal_internal__tid
        langcode
        name
      }
    }
    allNodeFicha {
      nodes {
        id
        title
        langcode
        drupal_internal__nid
        path {
          alias
        }
        field_categoria {
          drupal_internal__target_id
        }
        field_marca {
          drupal_internal__target_id
        }
        relationships {
            field_variantes {
            field_stripe_id
            field_precio
            field_color
            field_almacenamiento
          }
          field_imagen_principal {
            localFile {
              childImageSharp {
                gatsbyImageData(width: 400)
              }
            }
          }
        }
      }
    }
  }
`
export default TiendaPage
