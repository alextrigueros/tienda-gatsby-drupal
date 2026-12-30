/**
 * src/components/Paginacion.js
 * 
 * Control de paginación (primera / anterior / números de página /
 * siguiente / última), usado en el listado de la tienda.
 * Es un componente que no sabe nada de productos, solo recibe la página
 * actual y el total de páginas, y notifica al padre cuándo el usuario quiere
 * cambiar de página.
 */
import * as React from 'react'
import { useTranslation } from 'gatsby-plugin-react-i18next'
import { paginacion, paginacionBoton, paginacionActiva } from './tienda.module.css'

/**
 * Calcula qué números de página concretos hay que mostrar como botones,
 * mostrando como máximo 3 números a la vez.
 *
 * @param actual - Página actualmente seleccionada.
 * @param total - Número total de páginas disponibles.
 * @returns Array con los números de página a mostrar como botones.
 */
const calcularPaginasVisibles = (actual, total) => {
    const cantidad = Math.min(3, total)
    const inicio = Math.min(Math.max(actual - 1, 1), total - cantidad + 1)
    return Array.from({ length: cantidad }, (_, i) => inicio + i)
}

/**
 * Paginacion
 * Barra de navegación entre páginas de resultados.
 *
 * @param paginaActual - Página actualmente mostrada.
 * @param totalPaginas - Número total de páginas disponibles.
 * @param onCambiar - Función que se llama cuando el usuario quiere cambiar de página.
 * @returns Elemento JSX con los controles de paginación o nada si no hay más de una página.
 */
const Paginacion = ({ paginaActual, totalPaginas, onCambiar }) => {
    const { t } = useTranslation()

    // Con una sola página no hace falta ningún control de navegación.
    if (totalPaginas <= 1) return null

    const paginas = calcularPaginasVisibles(paginaActual, totalPaginas)

    return (
        <nav className={paginacion} aria-label={t('tienda.paginacion', 'Paginación')}>
            <button
                type="button"
                className={paginacionBoton}
                onClick={() => onCambiar(1)}
                disabled={paginaActual === 1}
                aria-label={t('tienda.primeraPagina', 'Primera página')}
                title={t('tienda.primeraPagina', 'Primera página')}
            >
                <b>{"<<"}</b>
            </button>

            <button
                type="button"
                className={paginacionBoton}
                onClick={() => onCambiar(paginaActual - 1)}
                disabled={paginaActual === 1}
                aria-label={t('tienda.paginaAnterior', 'Página anterior')}
                title={t('tienda.paginaAnterior', 'Página anterior')}
            >
                <b>{"<"}</b>
            </button>

            {paginas.map((p) => (
                <button
                    key={p}
                    type="button"
                    className={`${paginacionBoton} ${p === paginaActual ? paginacionActiva : ''}`}
                    onClick={() => onCambiar(p)}
                    aria-current={p === paginaActual ? 'page' : undefined}
                >
                    {p}
                </button>
            ))}

            <button
                type="button"
                className={paginacionBoton}
                onClick={() => onCambiar(paginaActual + 1)}
                disabled={paginaActual === totalPaginas}
                aria-label={t('tienda.paginaSiguiente', 'Página siguiente')}
                title={t('tienda.paginaSiguiente', 'Página siguiente')}
            >
                <b>{">"}</b>
            </button>

            <button
                type="button"
                className={paginacionBoton}
                onClick={() => onCambiar(totalPaginas)}
                disabled={paginaActual === totalPaginas}
                aria-label={t('tienda.ultimaPagina', 'Última página')}
                title={t('tienda.ultimaPagina', 'Última página')}
            >
                <b>{">>"}</b>
            </button>
        </nav>
    )
}

export default Paginacion
