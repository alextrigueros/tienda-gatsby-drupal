/**
 * src/pages/exito.js
 * 
 * Página de "pago completado" a la que se llega tras terminar una compra con
 * éxito en el checkout. No es accesible libremente escribiendo la URL, el
 * checkout navega aquí pasando 'state: { pago: true }' si alguien entra directamente 
 * sin ese estado, se le redirige a la portada.
 */
import * as React from 'react';
import { useEffect } from 'react';
import Layout from '../components/Layout';
import { graphql, navigate } from 'gatsby';
import { exitoContainer, mensajeExito, botonVolver } from '../components/exito.module.css';
import { useTranslation, useI18next, Link } from 'gatsby-plugin-react-i18next';
import { rutaIdioma } from '../utils/rutas';

/**
 * ExitoPage
 * 
 * @param location - Objeto 'location', es el indicador de que se llegó aquí desde
 *   un checkout completado con éxito (y no tecleando la URL directamente).
 * @returns Elemento JSX de la página de éxito, con mensaje y botón para volver a la tienda.
 */
const ExitoPage = ({ location }) => {
  const { t } = useTranslation();
  const { language } = useI18next();
  const pagoRealizado = Boolean(location && location.state && location.state.pago);

  // Actualizamos el título de la pestaña del navegador.
  useEffect(() => {
    document.title = t('exito.titulo');
  }, [t]);

  // Si se accede a esta página sin venir de un pago real, redirigimos a la portada en el idioma
  // actual. 'replace: true' evita que el usuario pueda volver aquí con el botón "atrás" del navegador.
  useEffect(() => {
    if (!pagoRealizado) navigate(rutaIdioma('/', language), { replace: true });
  }, [pagoRealizado, language]);

  return (
    <Layout>
      <div className={exitoContainer}>
        <h1 className={mensajeExito}>{t('exito.titulo')}</h1>
        <p>{t('exito.mensaje')}</p>

        <Link to="/tienda" className={botonVolver}>
          {t('exito.volverTienda')}
        </Link>
      </div>
    </Layout>
  );
};

// Query, solo trae las traducciones i18n necesarias para esta página.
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
  }
`;

export default ExitoPage;
