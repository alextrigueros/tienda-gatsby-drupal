/**
 * src/components/Layout.js
 * 
 * Componente general que envuelve el contenido de casi todas
 * las páginas. Centraliza también la obtención del listado de
 * páginas dinámicas de Drupal para construir el menú de navegación.
 */
import * as React from 'react';
import { useContext } from 'react';
import { container, content, footer, añadido } from './layout.module.css';
import Header from './Header';
import { CarritoContext } from '../context/CarritoContext';
import { useStaticQuery, graphql } from 'gatsby';
import { Helmet } from 'react-helmet';
import { useI18next, useTranslation } from 'gatsby-plugin-react-i18next';

/**
 * Layout
 * Envoltorio común de página, cabecera + contenido + pie.
 *
 * @param children - Contenido específico de cada página.
 * @param traducciones=[] - Enlaces de traducción de la
 *   página actual (uno por idioma disponible para ese contenido), que se pasan
 *   al Header para construir el selector de idioma.
 * @returns El layout completo de la página, con cabecera, contenido y pie.
 */
const Layout = ({ children, traducciones = [] }) => {
  // Mensaje de notificación del carrito: "Producto añadido!"
  const { mensaje } = useContext(CarritoContext);
  // Idioma actualmente activo, gestionado por gatsby-plugin-react-i18next.
  const { language } = useI18next();
  const { t } = useTranslation();

  // Traemos todas las páginas básicas de Drupal mediante una Static Query.
  // Luego filtramos las que correspondan al idioma actual.
  const data = useStaticQuery(graphql`
    query LayoutMenuQuery {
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

  // Filtramos las páginas básicas para quedarnos solo con las del idioma actual,
  // que son las que se mostrarán como enlaces en el menú de navegación del Header.
  const paginasDinamicas = data.allNodeBasicPage.nodes.filter((pagina) => pagina.langcode === language);

  return (
    <div className={container}>
      {/* Helmet inyecta/actualiza etiquetas del <head>, aquí fijamos el atributo lang
          del <html> para que coincida con el idioma activo. */}
      <Helmet htmlAttributes={{ lang: language }} />
      <Header paginasDinamicas={paginasDinamicas} traducciones={traducciones} />
      <main className={content}>
        {/* Alerta del carrito, muestra el mensaje traducido cuando se añade un producto.
            'mensaje' guarda una CLAVE de traducción (no el texto final), por eso se
            pasa a t() aquí para resolverla al idioma actual. */}
        {mensaje !== '' && <div className={añadido}>{t(mensaje)}</div>}
        {children}
      </main>
      <footer className={footer}>
        <p>{t('footer.derechos', { anio: new Date().getFullYear() })}</p>
      </footer>
    </div>
  );
};

export default Layout;
