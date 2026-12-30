/**
 * src/root-wrapper.js
 *
 * Componente "envoltorio raíz" de toda la aplicación.
 *
 * Se usa desde gatsby-browser.js y gatsby-ssr.js (a través de 'wrapRootElement') para
 * que el árbol de componentes sea idéntico tanto en el renderizado del servidor
 * como en el navegador, y para que los Contexts (sesión y carrito) envuelvan todas las
 * páginas y sobrevivan a la navegación entre ellas en vez de reiniciarse en cada ruta.
 */
import React from 'react';
import { CarritoProvider } from './context/CarritoContext';
import { AuthProvider } from './context/AuthContext';

/**
 * wrapRootElement
 * Envuelve el elemento raíz de Gatsby ('element', que representa toda la app ya
 * montada) con los Providers de contexto globales: Primero el de autenticación
 * (AuthProvider) y, dentro de él, el del carrito de compra (CarritoProvider).
 *
 * @param element - Árbol de React de toda la aplicación.
 * @returns El mismo 'element' envuelto en los Providers de contexto.
 */
export const wrapRootElement = ({ element }) => (
  <AuthProvider>
    <CarritoProvider>{element}</CarritoProvider>
  </AuthProvider>
);
