/**
 * src/components/ProductGrid.js
 * 
 * Rejilla (grid) que pinta una colección de productos usando ProductCard.
 * Componente puramente de presentación, no filtra ni ordena nada, simplemente
 * recorre el array que le pasan.
 */
import * as React from 'react'
import ProductCard from './ProductCard'
import { grid } from './productGrid.module.css'

/**
 * ProductGrid
 *
 * @param products - Array de productos ya filtrado/ordenado (o completo)
 * @returns Elemento JSX que representa la rejilla de productos.
 */
const ProductGrid = ({ products }) => {
    return (
        <div className={grid}>
            {/* .map() recorre el array de productos y por cada uno devuelve una ProductCard */}
            {products.map(product => (
                // Pasamos el objeto 'product' completo a la tarjeta.
                <ProductCard key={product.id} product={product} />
            ))}
        </div>
    )
}

export default ProductGrid
