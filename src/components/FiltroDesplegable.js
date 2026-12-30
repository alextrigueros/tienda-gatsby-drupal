/**
 * src/components/FiltroDesplegable.js
 *
 * Bloque desplegable (acordeón) genérico usado para agrupar los filtros de la
 * tienda (categorías, precio...). Es puramente de presentación, no sabe nada
 * del contenido de los filtros, solo muestra/oculta lo que le pasen como 'children'.
 */
import * as React from 'react'
import { useState } from 'react'
import { filtroDesplegable, filtroCabecera, filtroFlecha, filtroContenido } from './tienda.module.css'

/**
 * FiltroDesplegable
 * Contenedor con una cabecera clicable (título + flecha) que muestra u oculta
 * su contenido al pulsarla, manteniendo su propio estado de abierto/cerrado.
 *
 * @param titulo - Título mostrado en la cabecera del bloque.
 * @param children - Contenido que se muestra/oculta (los controles de filtro).
 * @param abiertoPorDefecto=true - Si el bloque empieza abierto o cerrado.
 * @returns {JSX.Element}
 */
const FiltroDesplegable = ({ titulo, children, abiertoPorDefecto = true }) => {
    const [abierto, setAbierto] = useState(abiertoPorDefecto)

    return (
        <div className={filtroDesplegable}>
            <button type="button" className={filtroCabecera} onClick={() => setAbierto(!abierto)}>
                <span>{titulo}</span>
                <span className={filtroFlecha}>▾</span>
            </button>
            {abierto && (
                <div className={filtroContenido}>
                    {children}
                </div>
            )}
        </div>
    )
}

export default FiltroDesplegable
