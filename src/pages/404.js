/**
 * src/pages/404.js
 * 
 * Página de error 404.
 */
import * as React from 'react';
import { Link } from 'gatsby';

/**
 * NotFoundPage
 * Esta página queda fuera del sistema de rutas con prefijo de idioma de
 * gatsby-plugin-react-i18next, por eso el texto se
 * muestra directamente en los dos idiomas a la vez.
 *
 * @returns Elemento JSX que representa la página de error 404.
 */
const NotFoundPage = () => (
  <main style={{ fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '80px 20px' }}>
    <h1>404</h1>
    <p>Página no encontrada / Page not found</p>
    <p>
      <Link to="/">Volver al inicio</Link> · <Link to="/en/">Back to home</Link>
    </p>
  </main>
);

export default NotFoundPage;

// Head, título de la pestaña del navegador para esta página.
export const Head = () => <title>404</title>;
