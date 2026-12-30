/**
 * src/utils/productos.js
 * 
 * Funciones de ayuda para trabajar con los datos de producto
 * tal ycomo llegan desde Drupal a través de GraphQL.
 */

/**
 * Convierte el precio que viene de Drupal (que puede llegar como texto o número,
 * y a veces vacío/indefinido) en un número de JavaScript.
 *
 * @param valor - Valor crudo del campo de precio.
 * @returns El precio como número, o null si el valor no es válido/está vacío.
 */
export const parsearPrecio = (valor) => {
  if (valor === undefined || valor === null || valor === '') return null;
  const numero = parseFloat(valor);
  return Number.isFinite(numero) ? numero : null;
};

/**
 * Calcula el precio "Desde" de un producto, el precio más bajo entre todas sus variantes.
 * Se usa en las tarjetas de producto del listado (<ProductCard>).
 *
 * @param producto - Nodo de producto de Drupal/GraphQL, con
 *   'relationships.field_variantes' siendo un array de variantes.
 * @returns El precio más bajo encontrado, o null si el producto no
 *   tiene variantes con precio válido.
 */
export const precioDesde = (producto) => {
  const variantes = producto?.relationships?.field_variantes || [];
  const precios = variantes.map((v) => parsearPrecio(v.field_precio)).filter((p) => p !== null);
  return precios.length > 0 ? Math.min(...precios) : null;
};

/**
 * Construye el texto que identifica a una variante concreta de un producto,
 * combinando color y almacenamiento (si existen), separados por un guion.
 * Ejemplo: "Negro - 256GB". Si falta alguno de los dos campos, simplemente se omite.
 *
 * @param variante - Variante de producto (paragraph--varianteproducto1).
 * @returns Texto descriptivo de la variante (puede ser '' si no hay ni color ni almacenamiento).
 */
export const detallesVariante = (variante) =>
  [variante?.field_color, variante?.field_almacenamiento].filter(Boolean).join(' - ');

/**
 * Formatea un precio numérico como texto en euros con 2 decimales, por ejemplo, 19.5 -> "19.50€".
 *
 * @param precio - Precio a formatear.
 * @returns Precio formateado con el símbolo del euro.
 */
export const formatearPrecio = (precio) => `${Number(precio).toFixed(2)}€`;
