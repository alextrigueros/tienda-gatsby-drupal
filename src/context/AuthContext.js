/**
 * src/context/AuthContext.js
 * 
 * Contexto global de autenticación del usuario.
 *
 * Gestiona todo el ciclo de vida de la sesión del usuario en el navegador:
 *  - Guarda los datos del usuario (incluido el token CSRF de Drupal) en localStorage.
 *  - Implementa una expiración "por inactividad" opcional (cuando el usuario NO ha
 *    marcado "recordarme"), si no hay actividad del ratón/teclado durante más de
 *    TIEMPO_MAXIMO_INACTIVIDAD, se cierra la sesión automáticamente.
 *  - Sincroniza la sesión entre varias pestañas abiertas del mismo navegador usando
 *    el evento 'storage'.
 *  - Comprueba contra Drupal que la cookie de sesión real sigue siendo válida
 *    (Drupal puede haber expirado la sesión en el servidor aunque localStorage
 *    siga teniendo los datos antiguos).
 *
 * La "sesión" aquí vive en dos sitios a la vez:
 *   1) La cookie de sesión de Drupal (gestionada por el propio navegador).
 *   2) Una copia de los datos de usuario + token CSRF en localStorage, que es lo que
 *      usa React para saber "soy el usuario X" sin tener que preguntar a Drupal en
 *      cada momento.
 */
import React, { createContext, useState, useEffect, useCallback } from 'react';
import { cerrarSesionDrupal, urlDrupal } from '../utils/drupal';

// Creamos el contexto de autenticación
export const AuthContext = createContext();

/** Clave usada en localStorage para guardar los datos de usuario. */
const CLAVE_STORAGE = 'drupal_user';

/** Tiempo de inactividad permitido (en ms) cuando el usuario no marca "mantener sesión iniciada". */
const TIEMPO_MAXIMO_INACTIVIDAD = 60 * 60 * 1000; // 1 hora

/**
 * Lee el usuario guardado en localStorage sin lanzar error si el contenido está
 * corrupto (JSON inválido). Si falla, limpia la clave para evitar que el
 * error se repita en cada lectura futura.
 *
 * @returns Los datos del usuario guardados, o null si no hay sesión o está corrupta.
 */
const leerUsuarioGuardado = () => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_STORAGE));
  } catch (error) {
    localStorage.removeItem(CLAVE_STORAGE);
    return null;
  }
};

/**
 * Genera una "firma" (cadena JSON) de un usuario ignorando el campo 'ultimaActividad',
 * que cambia constantemente sin que eso signifique un cambio real de sesión. Se usa
 * para decidir si hay que actualizar el estado de React al sincronizar entre pestañas,
 * evitando renders innecesarios cuando lo único que cambió fue la marca de tiempo.
 *
 * @param usuario - Objeto de usuario (puede incluir ultimaActividad).
 * @returns Cadena JSON estable para comparar, o null si no hay usuario.
 */
const firmaUsuario = (usuario) => {
  if (!usuario) return null;
  const { ultimaActividad, ...resto } = usuario;
  return JSON.stringify(resto);
};

/**
 * AuthProvider
 * Componente que envuelve la aplicación y expone
 * el estado de autenticación a través de AuthContext.
 *
 * @param children - Resto de la aplicación.
 * @returns Elemento JSX que envuelve a los hijos con el contexto de autenticación.
 */
export const AuthProvider = ({ children }) => {
  // Datos del usuario autenticado (o null si no hay sesión).
  const [usuario, setUsuario] = useState(null);
  // true cuando ya hemos mirado en localStorage si había una sesión guardada.
  const [sesionLista, setSesionLista] = useState(false);

  /**
   * Comprueba si hay una sesión guardada en localStorage y, si existe:
   *  - La expira si ha superado el tiempo de inactividad permitido (solo cuando 'recordar === false').
   *  - Si sigue siendo válida, renueva su marca de tiempo y la carga en el estado.
   *  - Verifica contra Drupal que la cookie real del servidor coincide
   *    con el token CSRF guardado, si no coincide, la cookie
   *    del servidor ha caducado y cerramos sesión localmente también.
   *
   * No recibe parámetros ni devuelve nada porque actúa sobre el estado interno del contexto y localStorage.
   *
   */
  const verificarSesion = useCallback(async () => {
    const datosUsuario = leerUsuarioGuardado();

    if (!datosUsuario) {
      setSesionLista(true);
      return;
    }

    // Control de expiración por inactividad (solo si el usuario no marcó "recordarme").
    if (datosUsuario.recordar === false) {
      const tiempoPasado = Date.now() - datosUsuario.ultimaActividad;

      // Si ha pasado más de 1 hora de inactividad, destruimos la sesión.
      if (tiempoPasado > TIEMPO_MAXIMO_INACTIVIDAD) {
        // Intentamos eliminar también la cookie de sesión en Drupal.
        try {
          await cerrarSesionDrupal(datosUsuario);
        } catch (error) {
          console.error('Error limpiando cookie del servidor: ', error);
        }

        setUsuario(null);
        localStorage.removeItem(CLAVE_STORAGE);
        setSesionLista(true);
        return;
      }

      // Si la sesión sigue viva, renovamos su marca de tiempo para darle otra hora más.
      datosUsuario.ultimaActividad = Date.now();
      localStorage.setItem(CLAVE_STORAGE, JSON.stringify(datosUsuario));
    }

    setUsuario(datosUsuario);
    setSesionLista(true);

    try {
      // Verificamos el token CSRF actual contra Drupal para comprobar la "salud" de
      // la cookie de sesión real de Drupal.
      const respuesta = await fetch(urlDrupal('/session/token'), { credentials: 'include' });

      if (respuesta.ok) {
        const tokenServidor = await respuesta.text();

        // Si Drupal nos devuelve un token distinto, nos está tratando como anónimos, lo que significa que
        // la cookie real ha caducado y hay que limpiar la sesión local también.
        if (tokenServidor !== datosUsuario.csrf_token) {
          console.warn('La cookie real de Drupal ha caducado.');
          setUsuario(null);
          localStorage.removeItem(CLAVE_STORAGE);
        }
      }
    } catch (error) {
      console.error('No se pudo verificar la sesión: ', error);
    }
  }, []);

  // Al montar el Provider, comprobamos la sesión guardada y actualizamos el estado
  // a los cambios de localStorage que ocurran en otras pestañas del mismo navegador, para
  // mantener la sesión sincronizada entre todas ellas (p. ej. si el usuario cierra
  // sesión en una pestaña, las demás también lo reflejan).
  useEffect(() => {
    verificarSesion();

    /**
     * Manejador del evento 'storage' del navegador (se dispara en las pestañas que
     * no hicieron el cambio, nunca en la que lo originó).
     * @param evento
     */
    const sincronizarPestañas = (evento) => {
      if (evento.key !== CLAVE_STORAGE) return;
      let nuevo = null;
      if (evento.newValue !== null) {
        try {
          nuevo = JSON.parse(evento.newValue);
        } catch (error) {
          nuevo = null;
        }
      }
      // Solo actualizamos el estado si ha cambiado algo real (ignorando la marca de
      // actividad), para no provocar actualizaciones innecesarias cada pocos segundos.
      setUsuario((actual) => (firmaUsuario(actual) === firmaUsuario(nuevo) ? actual : nuevo));
    };

    window.addEventListener('storage', sincronizarPestañas);
    return () => window.removeEventListener('storage', sincronizarPestañas);
  }, [verificarSesion]);

  const haySesion = Boolean(usuario);

  // Registro de actividad del usuario (ratón, teclado, clic, scroll), solo tiene
  // sentido cuando hay una sesión activa, ya que es lo que evita que expire por
  // inactividad. Se usa un pequeño retardo manual con setTimeout para no escribir
  // en localStorage en cada evento.
  useEffect(() => {
    if (!haySesion) return undefined;

    let temporizador = null;

    /** Marca actividad reciente, como máximo una vez cada 5 segundos. */
    const registrarActividad = () => {
      // Si ya hay una espera en curso, ignoramos este movimiento.
      if (temporizador) return;

      // Esperamos 5 segundos antes de volver a guardar en localStorage para no saturarlo.
      temporizador = setTimeout(() => {
        const datosUsuario = leerUsuarioGuardado();

        // Solo renovamos el tiempo si el usuario está en modo "sesión temporal".
        if (datosUsuario && datosUsuario.recordar === false) {
          datosUsuario.ultimaActividad = Date.now();
          localStorage.setItem(CLAVE_STORAGE, JSON.stringify(datosUsuario));
        }
        temporizador = null;
      }, 5000);
    };

    const eventos = ['mousemove', 'keydown', 'click', 'scroll'];
    eventos.forEach((evento) => window.addEventListener(evento, registrarActividad));

    return () => {
      eventos.forEach((evento) => window.removeEventListener(evento, registrarActividad));
      if (temporizador) clearTimeout(temporizador);
    };
  }, [haySesion]);

  /**
   * Guarda una nueva sesión de usuario.
   *
   * @param datosUsuario - Datos devueltos por Drupal tras el login (incluye csrf_token, logout_token, etc.).
   * @param recordar - true si el usuario marcó "mantener sesión iniciada"
   *   (sesión persistente, sin expiración por inactividad); false para sesión temporal.
   * @returns nada, actualiza el estado interno y localStorage.
   */
  const iniciarSesion = (datosUsuario, recordar) => {
    const datosCompletos = {
      ...datosUsuario,
      recordar,
      ultimaActividad: Date.now(),
    };

    setUsuario(datosCompletos);
    localStorage.setItem(CLAVE_STORAGE, JSON.stringify(datosCompletos));
  };

  /**
   * Cierra la sesión actual, intenta invalidar la cookie en Drupal (si tenemos
   * logout_token) y, en cualquier caso, limpia el estado local y localStorage.
   *
   * @returns Nada, actualiza el estado interno y localStorage.
   */
  const cerrarSesion = async () => {
    if (usuario && usuario.logout_token) {
      try {
        await cerrarSesionDrupal(usuario);
      } catch (error) {
        console.error('Error al cerrar sesión en Drupal: ', error);
      }
    }

    setUsuario(null);
    localStorage.removeItem(CLAVE_STORAGE);
  };

  return (
    <AuthContext.Provider value={{ usuario, sesionLista, iniciarSesion, cerrarSesion }}>
      {children}
    </AuthContext.Provider>
  );
};
