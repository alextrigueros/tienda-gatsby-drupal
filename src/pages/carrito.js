/**
 * src/pages/carrito.js
 * 
 * Página del carrito de la compra, lista los productos añadidos, permite cambiar
 * cantidades, eliminar líneas, vaciar el carrito por completo y pasar al checkout.
 */
import * as React from 'react';
import { useContext, useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { graphql, navigate } from 'gatsby';
import { CarritoContext, claveItem } from '../context/CarritoContext';
import { carritoContainer, carritoList, carritoItem, botonEliminar, precioTotal, botonesCantidad, espacioBotones, casilla, botonPagar, accionesCarrito, botonVaciar, seccionPagar } from '../components/carrito.module.css';
import { useTranslation, useI18next, Link } from 'gatsby-plugin-react-i18next';
import { rutaIdioma } from '../utils/rutas';

/**
 * FilaCarrito
 * Subcomponente que pinta una línea individual del carrito: nombre, cantidad,
 * precio unitario, subtotal, y los controles para eliminar la línea o cambiar
 * su cantidad (botones +/- y un input numérico).
 *
 * @param item - Línea del carrito { nombre, precio, cantidad, stripeId? }.
 * @returns Elemento JSX que representa la fila del carrito.
 */
const FilaCarrito = ({ item }) => {
    const { t } = useTranslation();
    const { eliminarDelCarrito, restarDelCarrito, agregarAlCarrito } = useContext(CarritoContext);

    // Estado local (independiente de la cantidad real del carrito) para controlar
    // el input donde el usuario escribe cuántas unidades sumar o restar de golpe.
    const [cantidadInput, setCantidadInput] = useState(1);

    // La cantidad usada al pulsar +/- siempre es un entero válido entre 1 y 99,
    // aunque en el input se haya escrito un valor vacío, negativo o decimal.
    const cantidadValida = Math.min(Math.max(1, Math.floor(cantidadInput) || 1), 99);

    // Nos aseguramos de que el precio sea un número (puede llegar como texto).
    const precioBase = parseFloat(item.precio);
    const subtotal = item.cantidad * precioBase;

    return (
        <li className={carritoItem}>
            {/* Mostramos los precios con .toFixed(2) para forzar siempre 2 decimales */}
            {item.nombre} - {item.cantidad} x {precioBase.toFixed(2)}€ = {subtotal.toFixed(2)}€
            <div className={espacioBotones}>
                <button className={botonEliminar} onClick={() => eliminarDelCarrito(item)}>
                    {t('carrito.eliminar')}
                </button>

                {/* Enviamos una copia del item con la cantidad indicada en el input, para
                    que CarritoContext sepa cuántas unidades sumar o restar exactamente */}
                <button className={botonesCantidad} onClick={() => restarDelCarrito({ ...item, cantidad: cantidadValida })}>-</button>
                <input
                    className={casilla}
                    type="number"
                    min="1"
                    max="99"
                    value={cantidadInput}
                    // Number() convierte el texto del input a número antes de guardarlo en el estado.
                    onChange={(e) => setCantidadInput(Number(e.target.value))}
                />
                <button className={botonesCantidad} onClick={() => agregarAlCarrito({ ...item, cantidad: cantidadValida })}>+</button>

            </div>
        </li>
    );
};

/**
 * ListaCarrito
 * Componente principal de la página, muestra la lista de productos del carrito
 * con su importe total, o un mensaje de "carrito vacío" si no hay nada todavía.
 *
 * @returns Elemento JSX que representa la lista del carrito y los botones de acción o vacío si no hay productos.
 */
const ListaCarrito = () => {
    const { t } = useTranslation();
    const { language } = useI18next();
    useEffect(() => {
        document.title = t('carrito.tituloDocumento');
    }, [t]);

    const { carrito, carritoListo, vaciarCarrito } = useContext(CarritoContext);

    // reduce() es un método de array de JS que va "acumulando" un valor a lo largo
    // de toda la lista en una única variable (aquí, 'total'). Recorremos el carrito
    // sumando (cantidad × precio) de cada línea para obtener el importe total.
    const totalPrecio = carrito.reduce((total, item) => {
        const precio = parseFloat(item.precio);
        return total + (item.cantidad * precio);
    }, 0); // El 0 inicial indica que el total empieza en 0€.


    /**
     * Pide confirmación al usuario antes de vaciar el carrito por completo, para
     * evitar borrados accidentales.
     * @returns Nada
     */
    const manejarVaciarCarrito = () => {
        if (window.confirm(t('carrito.confirmarVaciar'))) {
            vaciarCarrito();
        }
    };

    // Mientras no se ha terminado de leer el carrito guardado en localStorage, no
    // pintamos nada, así evitamos problemas de renderizado.
    if (!carritoListo) return null;

    if (carrito.length === 0) {
        return (
            <>
                <h3>{t('carrito.tuCarritoEstaVacio')}</h3>
                <Link to="/tienda">{t('carrito.volverTienda')}</Link>
            </>
        );
    }
    return (
        <div className={carritoContainer}>
            <ul className={carritoList}>
                {/* Recorremos el carrito pintando una FilaCarrito por cada producto */}
                {carrito.map((item) => (
                    <FilaCarrito key={claveItem(item)} item={item} />
                ))}
            </ul>
            <div className={accionesCarrito}>
                <button
                    onClick={manejarVaciarCarrito}
                    className={botonVaciar}
                >
                    {t('carrito.vaciarTodo')}
                </button>

                <div className={seccionPagar}>
                    <div className={precioTotal}>
                        <strong>{t('carrito.precioTotal')}: {totalPrecio.toFixed(2)}€</strong>
                    </div>
                    <button
                        onClick={() => navigate(rutaIdioma('/checkout', language))}
                        className={botonPagar}
                    >
                        {t('carrito.pagar')}
                    </button>
                </div>
            </div>
        </div>
    );
};

/**
 * CarritoPage
 * Página contenedora, solo añade el título y envuelve ListaCarrito en el Layout.
 * @returns Elemento JSX que representa la página completa del carrito.
 */
const CarritoPage = () => {
    const { t } = useTranslation();

    return (
        <Layout>
            <h1>{t('carrito.titulo')}</h1>
            <ListaCarrito />
        </Layout>
    );
}

// Query mínima, solo trae las traducciones i18n necesarias para esta página.
export const query = graphql`
  query($language: String!) {
    locales: allLocale(filter: {language: {eq: $language}}) {
      edges {
        node {
          ns
          data
          language
        }
      }
    }
  }
`
export default CarritoPage;
