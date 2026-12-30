/**
 * src/context/CarritoContext.js
 * 
 * Contexto global del carrito de la compra.
 *
 * Mantiene el array de productos del carrito en memoria y lo
 * persiste en localStorage para que sobreviva a recargas de página y se pueda leer
 * en la siguiente visita. También gestiona un pequeño sistema de notificación
 * ("Producto añadido!") que se muestra unos segundos y desaparece solo.
 *
 * Forma de cada elemento del carrito:
 *   {
 *     nombre: string,
 *     precio: number|string,
 *     cantidad: number (entero > 0),
 *     stripeId?: string  // id del "price" de Stripe de esta variante, si existe
 *   }
 */
import React, { createContext, useState, useEffect, useRef, useCallback } from 'react';

// Contexto de React que expone el estado y las acciones del carrito.
export const CarritoContext = createContext();

// Clave usada en localStorage para persistir el carrito.
const CLAVE_STORAGE = 'carrito';

// Cantidad máxima permitida por línea de carrito.
const CANTIDAD_MAXIMA = 99;

/**
 * Calcula el identificador único de una línea del carrito, se usa el id de precio
 * de Stripe de la variante si existe ('stripeId') y si no, el nombre del producto.
 * Dos items con la misma clave se consideran el mismo producto a la hora de sumar
 * cantidades, restar o eliminar.
 *
 * @param item - Elemento del carrito (o datos de un producto a añadir).
 * @returns Clave única del item dentro del carrito.
 */
export const claveItem = (item) => item.stripeId || item.nombre;

/**
 * Lee el carrito guardado en localStorage, descartando cualquier entrada corrupta o con forma inválida.
 *
 * @returns El carrito guardado (array de items válidos), o [] si no
 *   había nada guardado, el JSON era inválido, o no era un array.
 */
const leerCarritoGuardado = () => {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_STORAGE));
    if (!Array.isArray(guardado)) return [];
    return guardado.filter(
      (item) =>
        item &&
        typeof item.nombre === 'string' &&
        Number.isFinite(parseFloat(item.precio)) &&
        Number.isInteger(item.cantidad) &&
        item.cantidad > 0
    );
  } catch (error) {
    return [];
  }
};

/**
 * CarritoProvider
 * Componente Provider que envuelve toda la aplicación para
 * que cualquier componente pueda leer y modificar el carrito a través de 'useContext(CarritoContext)'.
 *
 * @param children - Resto de la aplicación.
 * @returns Elemento JSX que envuelve a los hijos con el contexto del carrito.
 */
export const CarritoProvider = ({ children }) => {
  const [mensaje, setMensaje] = useState('');
  // Guardamos el id del setTimeout en un ref (no en estado) porque no necesitamos
  // que su cambio provoque un re-render.
  const temporizadorMensaje = useRef(null);

  /**
   * Muestra una notificación temporal y la borra automáticamente a los 2 segundos.
   * Si ya había un mensaje visible, reinicia el temporizador.
   * 
   * @param texto - Texto o clave de traducción a mostrar.
   * @returns Nada
   */
  const mostrarMensaje = useCallback((texto) => {
    setMensaje(texto);
    if (temporizadorMensaje.current) clearTimeout(temporizadorMensaje.current);
    temporizadorMensaje.current = setTimeout(() => setMensaje(''), 2000);
  }, []);

  // Limpieza: si el Provider se desmontara (muy poco probable), cancelamos cualquier temporizador pendiente para evitar fugas.
  useEffect(() => () => {
    if (temporizadorMensaje.current) clearTimeout(temporizadorMensaje.current);
  }, []);

  // El carrito empieza vacío y se rellena desde localStorage
  // justo después de montar el componente.
  // 'carritoListo' indica cuándo ya se ha hecho esa lectura inicial.
  const [carrito, setCarrito] = useState([]);
  const [carritoListo, setCarritoListo] = useState(false);

  // Al montar, cargamos el
  // carrito guardado previamente.
  useEffect(() => {
    setCarrito(leerCarritoGuardado());
    setCarritoListo(true);
  }, []);

  // Cada vez que el carrito cambia, lo volvemos a guardar en localStorage, pero
  // solo después de la carga inicial (carritoListo), para no sobrescribir el
  // carrito guardado con el estado inicial vacío antes de haberlo leído.
  useEffect(() => {
    if (!carritoListo) return;
    try {
      localStorage.setItem(CLAVE_STORAGE, JSON.stringify(carrito));
    } catch (error) {
      console.error('No se pudo guardar el carrito: ', error);
    }
  }, [carrito, carritoListo]);

  /**
   * Normaliza una cantidad a un entero válido entre 1 y CANTIDAD_MAXIMA.
   * Si el valor no es un número válido, se usa 1 por defecto.
   *
   * @param cantidad - Cantidad "cruda" a validar.
   * @returns Entero entre 1 y CANTIDAD_MAXIMA.
   */
  const normalizarCantidad = (cantidad) => Math.min(Math.max(1, Math.floor(Number(cantidad)) || 1), CANTIDAD_MAXIMA);

  /**
   * Añade un producto al carrito. Si ya existe una línea con la misma clave,
   * suma la cantidad a la existente en vez de crear una línea duplicada.
   * Al terminar, muestra la notificación "carritoMensaje.mensaje".
   *
   * @param producto - { nombre, precio, cantidad, stripeId? }.
   * @returns Nada
   */
  const agregarAlCarrito = (producto) => {
    const cantidad = normalizarCantidad(producto.cantidad);
    setCarrito((anterior) => {
      const indice = anterior.findIndex((item) => claveItem(item) === claveItem(producto));
      if (indice === -1) return [...anterior, { ...producto, cantidad }];
      return anterior.map((item, i) =>
        i === indice ? { ...item, cantidad: Math.min(item.cantidad + cantidad, CANTIDAD_MAXIMA) } : item
      );
    });
    mostrarMensaje('carritoMensaje.mensaje');
  };

  /**
   * Resta unidades de un producto ya presente en el carrito. Si la cantidad
   * restante llega a 0 o menos, la línea se elimina por completo del carrito.
   *
   * @param producto - Producto y la cantidad a restar.
   * @returns Nada
   */
  const restarDelCarrito = (producto) => {
    const cantidad = normalizarCantidad(producto.cantidad);
    setCarrito((anterior) =>
      anterior.flatMap((item) => {
        if (claveItem(item) !== claveItem(producto)) return [item];
        return item.cantidad > cantidad ? [{ ...item, cantidad: item.cantidad - cantidad }] : [];
      })
    );
  };

  /**
   * Elimina por completo un producto del carrito, sin importar la cantidad que tuviera.
   *
   * @param producto - Producto a eliminar.
   * @returns Nada
   */
  const eliminarDelCarrito = (producto) => {
    setCarrito((anterior) => anterior.filter((item) => claveItem(item) !== claveItem(producto)));
  };

  /**
   * Vacía el carrito por completo.
   * @returns Nada
   */
  const vaciarCarrito = () => setCarrito([]);

  return (
    <CarritoContext.Provider
      value={{ carrito, carritoListo, agregarAlCarrito, restarDelCarrito, eliminarDelCarrito, mostrarMensaje, mensaje, vaciarCarrito }}
    >
      {children}
    </CarritoContext.Provider>
  );
};
