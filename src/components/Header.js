/**
 * src/components/Header.js
 * 
 * Cabecera del sitio: logo, menú de navegación (fijo + páginas dinámicas de
 * Drupal), contador del carrito, selector de idioma y menú de usuario (login/
 * registro o perfil + cerrar sesión según haya sesión iniciada o no).
 */
import * as React from 'react';
import { useContext } from 'react';
import { header, navLinks, navLinkItem, userMenu, logoutButton } from './layout.module.css';
import { CarritoContext } from '../context/CarritoContext';
import { AuthContext } from '../context/AuthContext';
import { Link as I18nLink, useTranslation, useI18next } from 'gatsby-plugin-react-i18next';
import { Link as GatsbyLink } from 'gatsby';
import { NID_PORTADA } from '../config';

const estiloIdioma = { margin: '0 5px', textDecoration: 'underline' };

/**
 * Header
 *
 * @param paginasDinamicas=[] - Páginas básicas de Drupal (ya filtradas por el idioma actual desde Layout.js).
 * @param traducciones=[] - Traducciones disponibles de la página actual, usadas para construir los enlaces de cambio de idioma apuntando a la URL real de cada traducción.
 * @returns Elemento JSX del header del sitio, con logo, menú de navegación, contador del carrito, selector de idioma y menú de usuario.
 */
const Header = ({ paginasDinamicas = [], traducciones = [] }) => {
  const { carrito } = useContext(CarritoContext);
  const { t } = useTranslation();
  const { usuario, cerrarSesion } = useContext(AuthContext);

  // Idiomas disponibles en el sitio y ruta original (sin prefijo de idioma) de la
  // página actual, necesarios para construir correctamente los enlaces de cambio de idioma.
  const { languages, originalPath } = useI18next();

  // Número total de artículos en el carrito (suma de cantidades, no de líneas distintas).
  const totalArticulos = carrito.reduce((total, item) => total + item.cantidad, 0);

  // Si la página actual viene de un nodo de Drupal con traducciones propias, el
  // cambio de idioma debe ir a la URL de la traducción real en Drupal.
  const esPaginaDrupal = traducciones && traducciones.length > 0;

  return (
    <header className={header}>
      <I18nLink to="/">
        <h3>{t('header.titulo')}</h3>
      </I18nLink>
      <ul className={navLinks}>
        {/* Enlaces de navegación fijos, iguales en todo el sitio */}
        <li className={navLinkItem}>
          <I18nLink to="/">{t('header.inicio')}</I18nLink>
        </li>
        <li className={navLinkItem}>
          <I18nLink to="/tienda">{t('header.tienda')}</I18nLink>
        </li>

        {/* Enlaces de navegación dinámicos, generados a partir de las páginas básicas de Drupal */}
        {paginasDinamicas.map((pagina) => {
          const alias = pagina.path ? pagina.path.alias : null;
          // Ocultamos la portada para no duplicar un enlace a ella: ya tenemos el
          // enlace fijo "Inicio" apuntando a "/" arriba.
          const esPortada = pagina.drupal_internal__nid === NID_PORTADA;

          if (!alias || esPortada) return null;
          return (
            <li key={pagina.id} className={navLinkItem}>
              {/* Usamos GatsbyLink (en vez de I18nLink) para respetar exactamente
                  la URL que define Drupal, sin que el plugin de i18n la reescriba. */}
              <GatsbyLink to={alias}>{pagina.title}</GatsbyLink>
            </li>
          );
        })}

        <li className={navLinkItem}>
          <I18nLink to="/carrito">
            {t('header.carrito')} ({totalArticulos})
          </I18nLink>
        </li>

        {/* Botones de cambio de idioma, uno por cada idioma configurado en gatsby-config.js */}
        <li className={navLinkItem}>
          {languages.map((lng) => {
            if (esPaginaDrupal) {
              // Buscamos la traducción de la página actual para ese idioma en Drupal,
              // si no existe traducción, mandamos al usuario a la portada de ese idioma.
              const traduccion = traducciones.find((trad) => trad.langcode === lng);
              const pathDestino = traduccion && traduccion.path && traduccion.path.alias ? traduccion.path.alias : '/';
              return (
                <GatsbyLink key={lng} to={pathDestino} style={estiloIdioma}>
                  {lng.toUpperCase()}
                </GatsbyLink>
              );
            }
            // Si la página actual no viene de Drupal, dejamos que el propio plugin de i18n resuelva el
            // cambio de idioma manteniendo la misma ruta "original" pero con el prefijo del idioma elegido.
            return (
              <I18nLink key={lng} to={originalPath} language={lng} style={estiloIdioma}>
                {lng.toUpperCase()}
              </I18nLink>
            );
          })}
        </li>

        {/* Enlaces de login/registro, solo visibles si NO hay sesión iniciada */}
        {!usuario && (
          <li className={navLinkItem}>
            <I18nLink to="/login">{t('header.login')}</I18nLink>
          </li>
        )}

        {!usuario && (
          <li className={navLinkItem}>
            <I18nLink to="/registro">{t('header.register')}</I18nLink>
          </li>
        )}

        {/* Menú de usuario (nombre + cerrar sesión), solo visible si hay sesión iniciada */}
        {usuario && (
          <li className={navLinkItem}>
            <div className={userMenu}>
              <I18nLink to="/perfil">{usuario.nombre}</I18nLink>
              <button onClick={cerrarSesion} className={logoutButton}>
                {t('header.salir')}
              </button>
            </div>
          </li>
        )}
      </ul>
    </header>
  );
};

export default Header;
