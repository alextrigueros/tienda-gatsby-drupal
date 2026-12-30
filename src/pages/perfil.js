/**
 * src/pages/perfil.js
 *
 * Página privada de perfil de usuario. Requiere sesión iniciada (redirige a
 * /login si no la hay). Permite:
 *  - Ver datos básicos del usuario (nombre, email, fecha de alta).
 *  - Subir/cambiar la foto de perfil (se guarda como Base64 en un campo de Drupal).
 *  - Ver y borrar direcciones de envío guardadas.
 *  - Ver y borrar tarjetas guardadas en Stripe.
 *  - Eliminar la cuenta por completo (fetch a Drupal).
 */
import * as React from 'react';
import { useContext, useEffect, useState, useCallback } from 'react';
import Layout from '../components/Layout';
import { AuthContext } from '../context/AuthContext';
import { navigate, graphql } from 'gatsby';
import { useTranslation, useI18next } from 'gatsby-plugin-react-i18next';
import * as estilos from '../components/perfil.module.css';
import { obtenerUsuarioPorUid, actualizarUsuario, eliminarUsuario, parsearDirecciones } from '../utils/drupal';
import { rutaIdioma } from '../utils/rutas';

/**
 * Avatar por defecto, un SVG sencillo.
 * Se usa cuando el usuario no ha subido ninguna foto de perfil.
 */
const AVATAR_POR_DEFECTO =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#e1e1e1"/><circle cx="50" cy="38" r="18" fill="#9aa0b5"/><path d="M14 92c0-20 16-34 36-34s36 14 36 34z" fill="#9aa0b5"/></svg>'
    );

/**
 * PerfilPage
 * @returns Elemento JSX de la página de perfil de usuario.
 */
const PerfilPage = () => {
    const { t } = useTranslation();
    const { language } = useI18next();
    const { usuario, sesionLista, cerrarSesion } = useContext(AuthContext);
    // Datos adicionales del usuario traídos de Drupal, email, fecha de alta, foto, stripeClientId y direcciones guardadas.
    const [datosPerfil, setDatosPerfil] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [cargandoFoto, setCargandoFoto] = useState(false);

    // Tarjetas guardadas en Stripe para este usuario.
    const [tarjetas, setTarjetas] = useState([]);
    const [cargandoTarjetas, setCargandoTarjetas] = useState(false);
    // Guarda que tarjeta se está borrando ahora mismo, para poder deshabilitar los botones correspondientes
    // mientras dura la operación y no permitir doble clic.
    const [procesandoBorrado, setProcesandoBorrado] = useState(null);
    const [eliminandoCuenta, setEliminandoCuenta] = useState(false);

    // Igual que procesandoBorrado, pero para saber qué dirección se está borrando.
    const [procesandoBorradoDir, setProcesandoBorradoDir] = useState(null);

    const uidUsuario = usuario?.uid;

    /**
     * Trae de Drupal los datos extendidos del usuario autenticado, email, fecha de
     * alta, foto en Base64, el id de cliente de Stripe y sus direcciones guardadas.
     *
     * @returns Nada
     */
    const obtenerDatosDrupal = useCallback(async () => {
        try {
            const usuarioDrupal = await obtenerUsuarioPorUid(uidUsuario);

            if (usuarioDrupal) {
                const atributos = usuarioDrupal.attributes;
                setDatosPerfil({
                    uuid: usuarioDrupal.id,
                    mail: atributos.mail,
                    created: atributos.created,
                    fotoBase64: atributos.field_foto_base64,
                    stripeClientId: atributos.field_client_id,
                    direcciones: parsearDirecciones(atributos.field_direccion)
                });
            }
        } catch (error) {
            console.error("Error al obtener los datos del perfil: ", error);
        } finally {
            setCargando(false);
        }
    }, [uidUsuario]);

    // Protección de la página, esperamos a que AuthContext termine de comprobar si
    // hay sesión guardada (sesionLista) antes de decidir nada. Si no hay usuario,
    // redirigimos a login, si lo hay, cargamos sus datos extendidos de Drupal.
    useEffect(() => {
        if (!sesionLista) return;
        if (!uidUsuario) {
            navigate(rutaIdioma('/login', language));
            return;
        }
        obtenerDatosDrupal();
    }, [sesionLista, uidUsuario, language, obtenerDatosDrupal]);

    // En cuanto sabemos el stripeClientId del usuario,
    // pedimos al endpoint /api/listar-tarjetas las tarjetas que tiene guardadas.
    useEffect(() => {
        if (!datosPerfil?.stripeClientId) return;

        const cargarTarjetas = async () => {
            setCargandoTarjetas(true);
            try {
                const respuesta = await fetch('/api/listar-tarjetas', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ stripeClientId: datosPerfil.stripeClientId })
                });
                if (respuesta.ok) {
                    const json = await respuesta.json();
                    setTarjetas(json.tarjetas || []);
                }
            } catch (error) {
                console.error("Error al cargar tarjetas: ", error);
            } finally {
                setCargandoTarjetas(false);
            }
        };
        cargarTarjetas();
    }, [datosPerfil?.stripeClientId]);

    /**
     * Convierte un archivo a una cadena Base64,
     * usando la API nativa FileReader del navegador.
     *
     * @param archivo - Archivo seleccionado por el usuario.
     * @returns Cadena "data:<mime>;base64,..." lista para guardar o mostrar en un <img>.
     */
    const convertirABase64 = (archivo) => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(archivo);
            reader.onload = () => resolve(reader.result);
            reader.onerror = error => reject(error);
        });
    };

    /**
     * Manejador del input de subida de foto de perfil, valida el tamaño, convierte
     * el archivo a Base64 y lo guarda en el campo field_foto_base64 del usuario en
     * Drupal mediante un PATCH. Al terminar, vuelve a pedir los datos del perfil
     * para refrescar la foto mostrada.
     *
     * @param e - Evento de cambio del input file.
     * @returns Nada
     */
    const manejarSubidaFoto = async (e) => {
        const archivo = e.target.files[0];
        // Si no se seleccionó ningún archivo, o aún no tenemos el uuid de Drupal del
        // usuario, no hacemos nada.
        if (!archivo || !datosPerfil?.uuid) return;

        // Límite de 2 MB
        if (archivo.size > 2 * 1024 * 1024) {
            window.alert(t('perfil.fotoDemasiadoGrande'));
            e.target.value = null;
            return;
        }

        setCargandoFoto(true);
        try {
            const base64String = await convertirABase64(archivo);

            // Enviamos la cadena Base64 a Drupal, actualizando solo ese campo.
            const respuesta = await actualizarUsuario(datosPerfil.uuid, { field_foto_base64: base64String }, usuario.csrf_token);

            if (respuesta.ok) {
                obtenerDatosDrupal();
            } else {
                window.alert(t('perfil.errorFoto'));
            }
        } catch (error) {
            console.error(error);
            window.alert(t('perfil.errorFoto'));
        } finally {
            setCargandoFoto(false);
            e.target.value = null;
        }
    };

    /**
     * Elimina una dirección guardada del usuario, con previa confirmación.
     * Reescribe el campo field_direccion de Drupal con el array
     * resultante, o 'null' si tras borrar ya no queda ninguna dirección.
     *
     * @param idDireccion - Id de la dirección a eliminar.
     * @returns Nada
     */
    const eliminarDireccion = async (idDireccion) => {
        if (!window.confirm(t('perfil.confirmarEliminarDireccion'))) {
            return;
        }

        setProcesandoBorradoDir(idDireccion);
        try {
            // Filtramos la dirección que se quiere borrar, dejando el resto intacto.
            const nuevasDirecciones = datosPerfil.direcciones.filter(dir => dir.id !== idDireccion);

            // Si el array queda vacío, mandamos null para limpiar el campo por completo
            // en vez de guardar un "[]".
            const valorAGuardar = nuevasDirecciones.length > 0 ? JSON.stringify(nuevasDirecciones) : null;

            const respuesta = await actualizarUsuario(datosPerfil.uuid, { field_direccion: valorAGuardar }, usuario.csrf_token);

            if (respuesta.ok) {
                // Actualizamos el estado local (sin recargar la página) para reflejar
                // el borrado inmediatamente en la interfaz.
                setDatosPerfil(prev => ({ ...prev, direcciones: nuevasDirecciones }));
            } else {
                window.alert(t('perfil.errorEliminarDireccion'));
            }
        } catch (error) {
            console.error("Error al borrar dirección:", error);
            window.alert(t('perfil.errorEliminarDireccion'));
        } finally {
            setProcesandoBorradoDir(null);
        }
    };

    /**
     * Borra una tarjeta concreta de Stripe, o todas, si no se indica ninguna en
     * particular, previa confirmación del usuario, usando el endpoint /api/borrar-tarjetas.
     *
     * @param paymentMethodId=null - Id de la tarjeta a borrar, o
     *   null para borrar todas las tarjetas guardadas del usuario.
     * @returns Nada
     */
    const borrarTarjeta = async (paymentMethodId = null) => {
        const mensajeConfirmacion = paymentMethodId
            ? t('perfil.confirmarBorradoIndividual')
            : t('perfil.confirmarBorrado');

        if (!window.confirm(mensajeConfirmacion)) return;

        setProcesandoBorrado(paymentMethodId || 'todas')

        try {
            const respuesta = await fetch('/api/borrar-tarjetas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    stripeClientId: datosPerfil.stripeClientId,
                    paymentMethodId: paymentMethodId
                })
            });

            if (respuesta.ok) {
                if (paymentMethodId) {
                    setTarjetas(anteriores => anteriores.filter(tarjeta => tarjeta.id !== paymentMethodId));
                } else {
                    setTarjetas([]);
                }
            } else {
                window.alert(t('perfil.errorBorrarTarjetas'));
            }
        } catch (error) {
            console.error("Error al borrar tarjetas: ", error);
            window.alert(t('perfil.errorBorrarTarjetas'));
        } finally {
            setProcesandoBorrado(null);
        }
    };

    /**
     * Elimina la cuenta del usuario por completo en Drupal, con previa
     * confirmación. Si tiene éxito, cierra la sesión local y redirige a la portada.
     *
     * @returns Nada
     */
    const eliminarCuenta = async () => {
        if (!window.confirm(t('perfil.confirmarEliminarCuenta'))) {
            return;
        }

        setEliminandoCuenta(true);
        try {
            const respuesta = await eliminarUsuario(datosPerfil.uuid, usuario.csrf_token);

            //Drupal devuelve un 204 cuando el borrado tiene éxito.
            if (respuesta.ok || respuesta.status === 204) {
                window.alert(t('perfil.cuentaEliminada'));
                await cerrarSesion();
                navigate(rutaIdioma('/', language));
            } else {
                throw new Error("Fallo en el borrado");
            }
        } catch (error) {
            console.error("Error al eliminar la cuenta:", error);
            window.alert(t('perfil.errorEliminarCuenta'));
            setEliminandoCuenta(false);
        }
    };

    // Mientras no sepamos si hay usuario autenticado, o mientras se están cargando
    // sus datos de Drupal, mostramos un estado de carga simple en vez del contenido del perfil.
    if (!usuario || cargando) {
        return (
            <Layout>
                <div className={estilos.estadoCargando}>
                    <p>{t('perfil.cargando')}</p>
                </div>
            </Layout>
        );
    }

    // Si el usuario tiene una foto guardada en Base64, la usamos directamente como
    // src del <img>, si no mostramos el avatar genérico.
    const avatarUrl = datosPerfil?.fotoBase64 ? datosPerfil.fotoBase64 : AVATAR_POR_DEFECTO;

    return (
        <Layout>
            <div className={estilos.contenedorPerfil}>
                <h2>{t('perfil.titulo')}</h2>

                <div className={estilos.tarjetaPerfil}>

                    <div className={estilos.fotoContenedor}>
                        <img src={avatarUrl} alt={t('perfil.altFoto')} className={estilos.fotoPerfil} />

                        <div>
                            <label className={estilos.fotoLabel}>
                                {cargandoFoto ? t('perfil.subiendoFoto') : t('perfil.cambiarFoto')}
                            </label>
                            <input
                                type="file"
                                accept="image/*"
                                onChange={manejarSubidaFoto}
                                disabled={cargandoFoto}
                                className={estilos.fotoInput}
                            />
                        </div>
                    </div>

                    <div className={estilos.datoFila}>
                        <span className={estilos.etiqueta}>{t('perfil.nombre')}</span>
                        <span className={estilos.valor}>{usuario.nombre}</span>
                    </div>

                    {datosPerfil && datosPerfil.mail && (
                        <div className={estilos.datoFila}>
                            <span className={estilos.etiqueta}>{t('perfil.email')}</span>
                            <span className={estilos.valor}>{datosPerfil.mail}</span>
                        </div>
                    )}

                    <div className={estilos.datoFila}>
                        <span className={estilos.etiqueta}>{t('perfil.miembroDesde')}</span>
                        <span className={estilos.valor}>
                            {datosPerfil && datosPerfil.created
                                ? new Date(datosPerfil.created).toLocaleDateString(language)
                                : '-'}
                        </span>
                    </div>

                    {datosPerfil?.direcciones && datosPerfil.direcciones.length > 0 && (
                        <div className={estilos.contenedorDireccion}>
                            <span className={estilos.etiqueta}>{t('perfil.direccionGuardada')}</span>
                            {datosPerfil.direcciones.map(dir => (
                                <div key={dir.id} className={estilos.direccionItem}>
                                    <div className={estilos.direccionInfo}>
                                        <strong>{dir.calle}</strong>
                                        <span>{dir.cp} - {dir.ciudad}</span>
                                    </div>
                                    <button
                                        onClick={() => eliminarDireccion(dir.id)}
                                        disabled={procesandoBorradoDir === dir.id}
                                        className={estilos.botonEliminar2}
                                    >
                                        {procesandoBorradoDir === dir.id ? t('perfil.borrando') : t('perfil.borrar')}
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {datosPerfil?.stripeClientId && (
                        <div className={estilos.contenedorMetodosPago}>
                            <span className={estilos.etiqueta}>{t('perfil.tarjetas')}</span>

                            {cargandoTarjetas ? (
                                <p className={estilos.textoCargandoTarjetas}>{t('perfil.cargandoTarjetas')}</p>
                            ) : tarjetas.length > 0 ? (
                                <div className={estilos.seccionTarjetas}>
                                    {tarjetas.map((tarjeta) => (
                                        <div key={tarjeta.id} className={estilos.tarjetaItem}>
                                            <div className={estilos.tarjetaInfo}>
                                                <span className={estilos.marcaTarjeta}>{tarjeta.card.brand}</span>
                                                <span>•••• {tarjeta.card.last4}</span>
                                            </div>
                                            <button
                                                onClick={() => borrarTarjeta(tarjeta.id)}
                                                disabled={procesandoBorrado === tarjeta.id || procesandoBorrado === 'todas'}
                                                className={estilos.botonEliminar2}
                                            >
                                                {procesandoBorrado === tarjeta.id ? t('perfil.borrando') : t('perfil.borrar')}
                                            </button>
                                        </div>
                                    ))}

                                    {tarjetas.length > 1 && (
                                        <div className={estilos.accionesTarjetas}>
                                            <button
                                                onClick={() => borrarTarjeta(null)}
                                                disabled={procesandoBorrado !== null}
                                                className={estilos.botonPeligro}
                                            >
                                                {procesandoBorrado === 'todas' ? t('perfil.borrando') : t('perfil.borrarTarjetas')}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <p className={estilos.textoSinTarjetas}>
                                    {t('perfil.sinTarjetas')}
                                </p>
                            )}
                        </div>
                    )}
                    <div className={estilos.seccionEliminarCuenta}>
                        <button
                            onClick={eliminarCuenta}
                            disabled={eliminandoCuenta}
                            className={estilos.botonPeligroGrande}
                        >
                            {eliminandoCuenta ? t('perfil.eliminandoCuenta') : t('perfil.eliminarCuentaBoton')}
                        </button>
                    </div>
                </div>
            </div>
        </Layout>
    );
};

// Query, solo trae las traducciones i18n necesarias para esta página.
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
`;

export default PerfilPage;
