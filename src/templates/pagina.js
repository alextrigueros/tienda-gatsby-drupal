/**
 * src/templates/pagina.js
 * 
 * Plantilla usada por gatsby-node.js para generar las páginas de contenido básico
 * de Drupal (tipo "basic_page"). Una misma plantilla sirve para todas esas páginas,
 * el 'context' que le pasa createPage (id, nid, language) determina qué datos trae
 * la query GraphQL de abajo para cada página concreta.
 *
 * Caso especial, si el título de la página contiene "sobre nosotros" / "about", se
 * interpreta el campo de texto con una pequeña "sintaxis" propia para mostrar un 
 * layout distinto con tarjetas, en vez del maquetado genérico de título + resumen +
 * contenido. Esta excepción se puede hacer con mas paginas si se necesita.
 *
 */
import * as React from 'react'
import { graphql } from 'gatsby'
import Layout from '../components/Layout'
import { introText, missionCard } from '../components/sobreNosotros.module.css'

/**
 * PaginaTemplate
 * 
 * @param data - Resultado de la query GraphQL.
 * @returns Elemento JSX que representa la página de contenido básico de Drupal.
 */
const PaginaTemplate = ({ data }) => {
  const pagina = data.nodeBasicPage
  const contenido = pagina.field_contenido || ''

  // Detectamos "a mano" si esta página es la de "Sobre nosotros" mirando su título.
  const isAboutUs = pagina.title.toLowerCase().includes("sobre nosotros") || pagina.title.toLowerCase().includes("about");

  if (isAboutUs) {
    // Formato de texto definido para esta página en concreto, cada línea del
    // campo field_contenido es o texto de introducción normal, o (si empieza con "- ")
    // el contenido de una "tarjeta". Dividimos el contenido en líneas,
    // quitamos las vacías, y separamos las que empiezan con guion (tarjetas)
    // del resto (texto de introducción).
    const lineas = contenido.split('\n').map(l => l.trim()).filter(l => l !== '');
    const textoIntro = lineas.filter(l => !l.startsWith('-')).join(' ');
    const tarjetas = lineas.filter(l => l.startsWith('-')).map(l => l.replace(/^- /, ''));

    return (
      <Layout traducciones={data.traducciones?.nodes}>
        <h1>{pagina.title}</h1>
        <p className={introText}>{textoIntro}</p>
        {tarjetas.map((texto, index) => (
          <div key={index} className={missionCard}><p>{texto}</p></div>
        ))}
      </Layout>
    )
  }

  // Maquetado genérico para el resto de páginas básicas, título, resumen opcional
  // y el contenido tal cual, sin ningún procesamiento especial.
  return (
    <Layout traducciones={data.traducciones?.nodes}>
      <h1>{pagina.title}</h1>
      {pagina.field_summary && <h3>{pagina.field_summary}</h3>}
      <hr />
      <p>{contenido}</p>
    </Layout>
  )
}

// Query GraphQL de la página, ejecutada en tiempo de build por Gatsby. Las variables
// $id, $language y $nid vienen del 'context' pasado a createPage en gatsby-node.js.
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
  nodeBasicPage(id: {eq: $id}) {
    title
    field_contenido
    field_summary
  }
  traducciones: allNodeBasicPage(filter: {drupal_internal__nid: {eq: $nid}}) {
    nodes {
      langcode
      path {
        alias
      }
    }
  }
}
`

/**
 * Head
 * API de Gatsby para definir el contenido del <head> de la página (aquí solo el
 * <title> de la pestaña del navegador), usando los mismos datos que ya trae la query.
 *
 * @param data - Mismo resultado de la query 'query' de arriba.
 * @returns Elemento JSX que representa el <title> de la página.
 */
export const Head = ({ data }) => <title>{data.nodeBasicPage.title}</title>

export default PaginaTemplate
