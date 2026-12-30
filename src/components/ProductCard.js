/**
 * src/components/ProductCard.js
 * 
 * Tarjeta de producto. Muestra la imagen principal,
 * el título, el precio "Desde" (el de la variante más barata)
 * y enlaza a la página de detalle del producto generada por Gatsby/Drupal.
 */
import * as React from 'react';
import { GatsbyImage, getImage } from 'gatsby-plugin-image';
import { Link } from 'gatsby';
import { useTranslation } from 'gatsby-plugin-react-i18next';
import { card, cardLink, title, price, productImage, cartbutton } from './productCard.module.css';
import { precioDesde, formatearPrecio } from '../utils/productos';

/**
 * ProductCard
 *
 * @param product - Producto (node--ficha) tal y como lo
 *   devuelve la query GraphQL, incluye `title`, `path.alias`, `relationships.field_imagen_principal`
 *   y `relationships.field_variantes`.
 * @returns Elemento JSX con la tarjeta de producto.
 */
const ProductCard = ({ product }) => {
  const { t } = useTranslation();
  // Procesamos la imagen principal que viene de Drupal.
  const imagen = getImage(product.relationships?.field_imagen_principal?.localFile);

  // Precio "Desde", el precio de la variante más barata de este producto.
  const precioMostrar = precioDesde(product);

  return (
    // El enlace usa directamente el alias (ruta) que viene de Drupal, para que coincida
    // exactamente con la página creada dinámicamente en gatsby.
    <Link to={product.path?.alias || '/tienda'} className={cardLink}>
      <div className={card}>
        <h2 className={title}>{product.title}</h2>

        {/* Comprobamos que la imagen exista antes de pintarla (el producto podría no tener imagen) */}
        {imagen && <GatsbyImage image={imagen} alt={product.title} objectFit="contain" className={productImage} />}

        {precioMostrar !== null && (
          <p className={price}>
            {t('productCard.precio', 'Desde')}: {formatearPrecio(precioMostrar)}
          </p>
        )}

        <span className={cartbutton}>{t('productCard.ver')}</span>
      </div>
    </Link>
  );
};

export default ProductCard;
