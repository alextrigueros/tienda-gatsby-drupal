/**
 * src/pages/checkout.js
 * 
 * Página de pago (checkout). Es el fichero más complejo del proyecto, integra
 * Stripe Elements para capturar los datos de la tarjeta, gestiona dos flujos de
 * usuario completamente distintos (cliente con sesión iniciada e invitado), el
 * botón de pago exprés (Apple Pay / Google Pay), el guardado opcional de tarjetas
 * y direcciones en Drupal, y el envío del recibo por correo al terminar.
 *
 * Flujo general de la página:
 *  1) CheckoutPage (el componente exportado por defecto) crea el PaymentIntent en
 *     el servidor (usando /api/crear-sesion-pago) en cuanto se conoce el carrito y,
 *     si hay sesión, los datos del usuario.
 *  2) Con el 'clientSecret' obtenido, envuelve el formulario en el <Elements>
 *     provider de Stripe (necesario para que los componentes de Stripe Elements
 *     funcionen).
 *  3) Según haya sesión iniciada o no, se muestra FormularioPersonalizado (con
 *     acceso a direcciones/tarjetas guardadas) o FormularioInvitado (con la
 *     opción de crear una cuenta durante la propia compra).
 */
import * as React from 'react';
import { useState, useEffect, useContext, useRef, useMemo } from 'react';
import Layout from '../components/Layout';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardNumberElement, useStripe, useElements, ExpressCheckoutElement } from '@stripe/react-stripe-js';
import { CarritoContext, claveItem } from '../context/CarritoContext';
import { AuthContext } from '../context/AuthContext';
import { useI18next, useTranslation } from 'gatsby-plugin-react-i18next';
import { graphql, navigate } from 'gatsby';
import * as estilos from '../components/checkout.module.css';
import { FuerzaPassword, CoincidenciaPassword } from '../components/IndicadorPassword';
import { CampoCalle, CamposCiudadCp, CamposTarjeta, CamposFacturacion } from '../components/CamposCheckout';
import CampoPassword from '../components/CampoPassword';
import { validarPassword } from '../utils/password';
import { rutaIdioma } from '../utils/rutas';
import { calcularTotal, enviarReciboCompra } from '../utils/recibo';
import {
  iniciarSesionDrupal,
  registrarUsuarioDrupal,
  obtenerUsuarioPorUid,
  actualizarUsuario,
  parsearDirecciones,
} from '../utils/drupal';

// Instancia de Stripe.js para el navegador, inicializada con
// la clave pública. Si falta la variable de entorno, dejamos
// stripePromise como null y avisamos en consola, el
// checkout seguirá "renderizando" pero no podrá completar ningún pago.
const clavePublicaStripe = process.env.GATSBY_STRIPE_PUBLISHABLE_KEY;
const stripePromise = clavePublicaStripe ? loadStripe(clavePublicaStripe) : null;
if (!clavePublicaStripe && typeof window !== 'undefined') {
  console.error('Falta GATSBY_STRIPE_PUBLISHABLE_KEY en el archivo .env');
}

/**
 * usePagoExpress
 * Hook personalizado que construye el manejador 'onConfirm' del botón de pago
 * exprés de Stripe (Apple Pay / Google Pay / tarjeta guardada del navegador, usando
 * <ExpressCheckoutElement>).
 *
 * @param clientSecret - Secreto de cliente del PaymentIntent ya creado.
 * @param alCompletar - Callback a ejecutar si el pago se confirma con éxito.
 * @param setMensajeError - Setter de React para mostrar un error en pantalla si falla.
 * @returns Manejador asíncrono para el evento onConfirm de <ExpressCheckoutElement>.
 */
const usePagoExpress = ({ clientSecret, alCompletar, setMensajeError }) => {
  const stripe = useStripe();
  const elements = useElements();
  const { language } = useI18next();

  return async () => {
    if (!stripe || !elements) return;
    try {
      const { error } = await stripe.confirmPayment({
        elements,
        clientSecret,
        confirmParams: { return_url: `${window.location.origin}${rutaIdioma('/exito', language)}` },
        redirect: 'if_required',
      });
      if (error) {
        setMensajeError(error.message);
      } else {
        alCompletar();
      }
    } catch (error) {
      console.error('Error en el pago exprés: ', error);
      setMensajeError(error.message);
    }
  };
};

/**
 * Casilla
 * Checkbox reutilizable con su etiqueta, usado por todo el formulario de checkout
 *
 * @param id - Id del input (y del htmlFor de la etiqueta asociada).
 * @param marcada - Si la casilla está marcada.
 * @param onCambiar - Callback a ejecutar cuando cambia el estado de la casilla.
 * @param texto - Texto de la etiqueta.
 * @param estilo - Estilos en línea adicionales para el contenedor.
 * @returns Elemento JSX del checkbox
 */
const Casilla = ({ id, marcada, onCambiar, texto, estilo }) => (
  <div className={estilos.contenedorCasilla} style={estilo}>
    <input
      type="checkbox"
      id={id}
      checked={marcada}
      onChange={(e) => onCambiar(e.target.checked)}
      className={estilos.casillaCheckbox}
    />
    <label htmlFor={id} className={estilos.casillaLabel}>
      {texto}
    </label>
  </div>
);

/**
 * FormularioPersonalizado
 * Formulario de pago para clientes con sesión iniciada, permite elegir entre
 * direcciones de envío ya guardadas (o escribir una nueva) y entre tarjetas ya
 * guardadas en Stripe (o introducir una nueva), además de marcar la opción de
 * guardar la nueva dirección/tarjeta de cara a futuras compras.
 *
 * @param clientSecret - Secreto de cliente del PaymentIntent ya creado.
 * @param stripeClientId - Id del Customer de Stripe del usuario (si ya tiene uno).
 * @param direccionesPrevias - Direcciones de envío guardadas del usuario.
 * @param userUuid - UUID (JSON:API) del usuario en Drupal, necesario para los PATCH de guardado.
 * @param emailUsuario - Email del usuario, usado al enviar el recibo.
 * @param alCompletarPago - Callback a ejecutar cuando el pago termina con éxito.
 * @returns Elemento JSX del formulario de pago para usuarios con sesión iniciada.
 */
const FormularioPersonalizado = ({ clientSecret, stripeClientId, direccionesPrevias, userUuid, emailUsuario, alCompletarPago }) => {
  const { t } = useTranslation();
  const stripe = useStripe();
  const elements = useElements();

  const { carrito } = useContext(CarritoContext);
  const { usuario } = useContext(AuthContext);

  const [cargando, setCargando] = useState(false);
  const [mensajeError, setMensajeError] = useState(null);
  const [nombre, setNombre] = useState(usuario ? usuario.nombre : '');

  const direccionesGuardadas = direccionesPrevias || [];
  const direccionInicial = direccionesGuardadas.length > 0 ? direccionesGuardadas[0] : null;

  const [direccionSeleccionadaId, setDireccionSeleccionadaId] = useState(direccionInicial ? direccionInicial.id : 'nueva');
  const [calleEnvio, setCalleEnvio] = useState(direccionInicial ? direccionInicial.calle : '');
  const [ciudadEnvio, setCiudadEnvio] = useState(direccionInicial ? direccionInicial.ciudad : '');
  const [cpEnvio, setCpEnvio] = useState(direccionInicial ? direccionInicial.cp : '');
  const [guardarDireccionEnvio, setGuardarDireccionEnvio] = useState(false);

  const [editandoDireccion, setEditandoDireccion] = useState(false);

  const [tarjetasGuardadas, setTarjetasGuardadas] = useState([]);
  const [tarjetaSeleccionadaId, setTarjetaSeleccionadaId] = useState('');
  const [guardarTarjeta, setGuardarTarjeta] = useState(false);

  const [usarEnvioComoFacturacion, setUsarEnvioComoFacturacion] = useState(false);
  const [facturacion, setFacturacion] = useState({ calle: '', ciudad: '', cp: '' });

  const envioComoFacturacion = usarEnvioComoFacturacion && direccionSeleccionadaId !== 'misma';

  const manejarExpress = usePagoExpress({ clientSecret, alCompletar: alCompletarPago, setMensajeError });

  /**
   * Manejador del <select> de dirección de envío, según la opción elegida, rellena
   * (o vacía) los campos de calle/ciudad/CP, y oculta el modo edición al cambiar
   * de dirección (hasta que el usuario pulse explícitamente "Editar" de nuevo).
   *
   * @param e - Evento de cambio del select.
   * @returns Nada
   */
  const handleDireccionChange = (e) => {
    const val = e.target.value;
    setDireccionSeleccionadaId(val);
    setEditandoDireccion(false);
    if (val === 'nueva' || val === 'misma') {
      setCalleEnvio('');
      setCiudadEnvio('');
      setCpEnvio('');
    } else {
      const dir = direccionesGuardadas.find((d) => d.id === val);
      if (dir) {
        setCalleEnvio(dir.calle);
        setCiudadEnvio(dir.ciudad);
        setCpEnvio(dir.cp);
      }
    }
  };

  // Al montar el formulario, cargamos las
  // tarjetas guardadas del usuario usando /api/listar-tarjetas.
  useEffect(() => {
    if (!stripeClientId) {
      // Si el usuario todavía no tiene un Customer de Stripe asociado, no hay
      // tarjetas que listar: forzamos directamente el modo "tarjeta nueva".
      setTarjetaSeleccionadaId('nueva');
      return undefined;
    }

    // Bandera para evitar actualizar el estado si el componente se desmonta antes de que termine esta petición.
    let cancelado = false;
    const cargarTarjetas = async () => {
      try {
        const respuesta = await fetch('/api/listar-tarjetas', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stripeClientId }),
        });
        if (cancelado) return;
        if (respuesta.ok) {
          const json = await respuesta.json();
          const tarjetas = json.tarjetas || [];
          setTarjetasGuardadas(tarjetas);
          // Si hay tarjetas guardadas, preseleccionamos la primera, si no, "nueva".
          setTarjetaSeleccionadaId(tarjetas.length > 0 ? tarjetas[0].id : 'nueva');
        } else {
          setTarjetaSeleccionadaId('nueva');
        }
      } catch (error) {
        console.error('Error al cargar tarjetas guardadas: ', error);
        if (!cancelado) setTarjetaSeleccionadaId('nueva');
      }
    };
    cargarTarjetas();
    return () => {
      cancelado = true;
    };
  }, [stripeClientId]);

  /**
   * Manejador del envío del formulario, calcula la dirección de envío y
   * facturación definitivas según las opciones elegidas, confirma el pago con
   * Stripe (usando una tarjeta guardada o los campos de <CamposTarjeta>), y, si
   * tiene éxito, opcionalmente guarda la nueva dirección en Drupal y envía el recibo.
   *
   * @param evento - Evento de submit del formulario.
   * @returns Nada
   */
  const manejarPago = async (evento) => {
    evento.preventDefault();
    if (!stripe || !elements) return;

    setCargando(true);
    setMensajeError(null);

    try {
      const tarjetaGuardadaSeleccionada = tarjetasGuardadas.find((tarjeta) => tarjeta.id === tarjetaSeleccionadaId);

      let direccionEnvioFinal = { ...facturacion };

      if (direccionSeleccionadaId === 'misma') {
        // Si se eligió usar la dirección de facturación de una tarjeta guardada
        // como dirección de envío, la extraemos de los datos de esa tarjeta en Stripe.
        if (tarjetaSeleccionadaId !== 'nueva' && tarjetaGuardadaSeleccionada) {
          const address = tarjetaGuardadaSeleccionada.billing_details?.address || {};
          direccionEnvioFinal = {
            calle: address.line1 || '',
            ciudad: address.city || '',
            cp: address.postal_code || '',
          };
        }
      } else {
        direccionEnvioFinal = { calle: calleEnvio, ciudad: ciudadEnvio, cp: cpEnvio };
      }

      // Sin una dirección de envío completa no se puede continuar con el pedido.
      if (!direccionEnvioFinal.calle || !direccionEnvioFinal.ciudad || !direccionEnvioFinal.cp) {
        setMensajeError(t('checkout.errorDireccion'));
        setCargando(false);
        return;
      }

      const datosShipping = {
        name: nombre,
        address: {
          line1: direccionEnvioFinal.calle,
          city: direccionEnvioFinal.ciudad,
          postal_code: direccionEnvioFinal.cp,
          country: 'ES',
        },
      };

      const datosBilling = {
        name: nombre,
        address: {
          line1: envioComoFacturacion ? direccionEnvioFinal.calle : facturacion.calle,
          city: envioComoFacturacion ? direccionEnvioFinal.ciudad : facturacion.ciudad,
          postal_code: envioComoFacturacion ? direccionEnvioFinal.cp : facturacion.cp,
          country: 'ES',
        },
      };

      let resultado;
      if (tarjetaSeleccionadaId !== 'nueva') {
        // Pago con una tarjeta ya guardada, solo hace falta indicar su id.
        resultado = await stripe.confirmCardPayment(clientSecret, {
          payment_method: tarjetaSeleccionadaId,
          shipping: datosShipping,
        });
      } else {
        // Pago con una tarjeta nueva, tomamos los datos directamente del
        // <CardNumberElement> de Stripe Elements (nunca pasan por nuestro código).
        resultado = await stripe.confirmCardPayment(clientSecret, {
          payment_method: { card: elements.getElement(CardNumberElement), billing_details: datosBilling },
          shipping: datosShipping,
          // Si el usuario marca "guardar tarjeta", pedimos a Stripe que la deje
          // lista para cobros futuros sin que el titular esté presente ('off_session').
          setup_future_usage: guardarTarjeta ? 'off_session' : undefined,
        });
      }

      if (resultado.error) {
        setMensajeError(resultado.error.message);
        setCargando(false);
        return;
      }

      if (resultado.paymentIntent.status === 'succeeded') {
        // Si el usuario escribió una dirección nueva y marcó guardarla, la
        // añadimos a su lista de direcciones en Drupal.
        if (direccionSeleccionadaId === 'nueva' && guardarDireccionEnvio && userUuid && usuario) {
          try {
            const nuevaDireccion = { id: Date.now().toString(), calle: calleEnvio, ciudad: ciudadEnvio, cp: cpEnvio };
            await actualizarUsuario(
              userUuid,
              { field_direccion: JSON.stringify([...direccionesGuardadas, nuevaDireccion]) },
              usuario.csrf_token
            );
          } catch (error) {
            console.error('Error guardando la dirección en Drupal', error);
          }
        }

        // Enviamos el recibo de compra por correo a través del webform de Drupal.
        await enviarReciboCompra({
          carrito,
          email: emailUsuario,
          nombre,
          direccion: direccionEnvioFinal,
          csrfToken: usuario?.csrf_token,
        });

        alCompletarPago();
      } else {
        // Caso raro: el pago no dio error pero tampoco quedó en estado 'succeeded'
        setMensajeError(t('checkout.errorEstadoPago'));
        setCargando(false);
      }
    } catch (error) {
      console.error('Error al procesar el pago: ', error);
      setMensajeError(t('checkout.errorEstadoPago'));
      setCargando(false);
    }
  };

  const tarjetaGuardadaActual = tarjetasGuardadas.find((tarjeta) => tarjeta.id === tarjetaSeleccionadaId);
  const direccionFacturacionTarjeta = tarjetaGuardadaActual?.billing_details?.address;

  return (
    <form onSubmit={manejarPago} className={estilos.formularioPago}>
      <div>
        {/* Botón de pago exprés de Stripe (Apple Pay / Google Pay / Link, según disponibilidad del navegador) */}
        <ExpressCheckoutElement onConfirm={manejarExpress} />
      </div>

      <div className={estilos.seccionEnvio}>
        <h3 className={estilos.tituloSeccion}>{t('checkout.datosEnvio')}</h3>

        <div className={estilos.grupoInputEspaciado}>
          <label className={estilos.etiqueta}>{t('checkout.seleccionarDireccion')}</label>
          <select value={direccionSeleccionadaId} onChange={handleDireccionChange} className={estilos.selectorTarjeta}>
            {direccionesGuardadas.map((dir) => (
              <option key={dir.id} value={dir.id}>
                {dir.calle}, {dir.ciudad} ({dir.cp})
              </option>
            ))}
            <option value="nueva">+ {t('checkout.usarNuevaDireccion')}</option>
            {direccionesGuardadas.length > 0 && <option disabled>──────────</option>}
            <option value="misma">{t('checkout.usarFacturacionEnvio')}</option>
          </select>
        </div>

        {direccionSeleccionadaId === 'misma' ? (
          <div className={estilos.tarjetaSeleccionadaInfo}>{t('checkout.mismoEnvio')}</div>
        ) : (
          <>
            {direccionSeleccionadaId !== 'nueva' && (
              <Casilla id="editarDireccion" marcada={editandoDireccion} onCambiar={setEditandoDireccion} texto={t('checkout.editar')} />
            )}

            {direccionSeleccionadaId === 'nueva' || editandoDireccion ? (
              <>
                <CampoCalle
                  valor={calleEnvio}
                  onCambiar={setCalleEnvio}
                  onSeleccionar={({ calle, ciudad, cp }) => {
                    setCalleEnvio(calle);
                    setCiudadEnvio(ciudad);
                    setCpEnvio(cp);
                  }}
                />
                <CamposCiudadCp ciudad={ciudadEnvio} cp={cpEnvio} onCiudad={setCiudadEnvio} onCp={setCpEnvio} />

                {direccionSeleccionadaId === 'nueva' && (
                  <Casilla
                    id="guardarDireccionEnvio"
                    marcada={guardarDireccionEnvio}
                    onCambiar={setGuardarDireccionEnvio}
                    texto={t('checkout.guardarDireccion')}
                  />
                )}
              </>
            ) : (
              <div className={estilos.tarjetaSeleccionadaInfo}>
                {calleEnvio}, {ciudadEnvio} ({cpEnvio})
              </div>
            )}
          </>
        )}
      </div>

      <div className={estilos.seccionEnvio}>
        <h3 className={estilos.tituloSeccion}>{t('checkout.metodoPago')}</h3>

        {tarjetasGuardadas.length > 0 && (
          <div className={estilos.grupoInputEspaciado}>
            <label className={estilos.etiqueta}>{t('checkout.seleccionarTarjeta')}</label>
            <select
              value={tarjetaSeleccionadaId}
              onChange={(e) => setTarjetaSeleccionadaId(e.target.value)}
              className={estilos.selectorTarjeta}
            >
              {tarjetasGuardadas.map((tarjeta) => (
                <option key={tarjeta.id} value={tarjeta.id}>
                  {tarjeta.card.brand.toUpperCase()} {t('checkout.terminadaEn')} {tarjeta.card.last4}
                </option>
              ))}
              <option value="nueva">+ {t('checkout.usarNuevaTarjeta')}</option>
            </select>
          </div>
        )}

        {tarjetaSeleccionadaId !== 'nueva' ? (
          <div className={estilos.tarjetaSeleccionadaInfo}>
            <p>{t('checkout.pagoConGuardada')}</p>
            {direccionFacturacionTarjeta && direccionFacturacionTarjeta.line1 && (
              <div>
                <strong>{t('checkout.facturacion')}</strong>
                <br />
                {direccionFacturacionTarjeta.line1} - {direccionFacturacionTarjeta.postal_code} - {direccionFacturacionTarjeta.city}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className={estilos.grupoInputEspaciado}>
              <label className={estilos.etiqueta}>{t('checkout.titularTarjeta')}</label>
              <input
                type="text"
                id="nombre"
                className={estilos.inputTexto}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder={t('checkout.nombreCompleto')}
                required
              />
            </div>

            <CamposTarjeta />

            <div>
              <h4 className={estilos.tituloSeccion}>{t('checkout.direccionFacturacion')}</h4>

              {/* El atajo de "usar el envío como facturación" solo tiene sentido si
                  hay una sección de envío escrita o añadida (no cuando ya se está
                  usando la facturación de la tarjeta como dirección de envío) */}
              {direccionSeleccionadaId !== 'misma' && (
                <Casilla
                  id="usarEnvioComoFacturacion"
                  marcada={usarEnvioComoFacturacion}
                  onCambiar={setUsarEnvioComoFacturacion}
                  texto={t('checkout.usarEnvioFacturacion')}
                  estilo={{ marginBottom: '15px' }}
                />
              )}

              <CamposFacturacion
                valores={facturacion}
                onCambiar={setFacturacion}
                requerido={!envioComoFacturacion}
                deshabilitado={envioComoFacturacion}
              />
            </div>

            <Casilla
              id="guardarTarjeta"
              marcada={guardarTarjeta}
              onCambiar={setGuardarTarjeta}
              texto={t('checkout.guardarTarjeta')}
              estilo={{ border: 'none' }}
            />
          </>
        )}
      </div>

      {mensajeError && <div className={estilos.mensajeError}>{mensajeError}</div>}

      <button type="submit" disabled={!stripe || cargando} className={estilos.botonConfirmar}>
        {cargando ? t('checkout.procesando') : t('checkout.pagar')}
      </button>
    </form>
  );
};

/**
 * FormularioInvitado
 * Formulario de pago para compradores sin sesión iniciada. No tiene direcciones
 * ni tarjetas guardadas que ofrecer (todo se escribe desde cero), pero incluye la
 * opción de crear una cuenta nueva durante la propia compra, si se marca, la
 * cuenta se crea en Drupal antes de cobrar (para no cobrar si falla el registro),
 * y tras un pago exitoso se inicia sesión automáticamente con esa cuenta nueva.
 *
 * @param clientSecret - Secreto de cliente del PaymentIntent ya creado.
 * @param alPagoConfirmado - Callback a ejecutar en cuanto el pago se confirma.
 * @param alCompletarPago - Callback a ejecutar cuando todo el proceso (pago + registro opcional + recibo) ha terminado.
 * @returns Elemento JSX del formulario de pago para usuarios invitados.
 */
const FormularioInvitado = ({ clientSecret, alPagoConfirmado, alCompletarPago }) => {
  const { t } = useTranslation();
  const stripe = useStripe();
  const elements = useElements();

  const { carrito } = useContext(CarritoContext);
  const { iniciarSesion } = useContext(AuthContext);

  const [cargando, setCargando] = useState(false);
  const [mensajeError, setMensajeError] = useState(null);

  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [titularTarjeta, setTitularTarjeta] = useState('');

  const [quiereRegistrarse, setQuiereRegistrarse] = useState(false);
  const [passwordCuenta, setPasswordCuenta] = useState('');
  const [confirmarPasswordCuenta, setConfirmarPasswordCuenta] = useState('');
  const [errorRegistro, setErrorRegistro] = useState('');

  const [calleEnvio, setCalleEnvio] = useState('');
  const [ciudadEnvio, setCiudadEnvio] = useState('');
  const [cpEnvio, setCpEnvio] = useState('');

  const [usarEnvioComoFacturacion, setUsarEnvioComoFacturacion] = useState(false);
  const [facturacion, setFacturacion] = useState({ calle: '', ciudad: '', cp: '' });

  const manejarExpress = usePagoExpress({ clientSecret, alCompletar: alCompletarPago, setMensajeError });

  /**
   * Tras un pago exitoso en el que el usuario marca "crear cuenta", inicia sesión
   * con la cuenta recién registrada, crea su Customer de Stripe y
   * guarda el nombre elegido y el stripeClientId en su perfil de Drupal.
   *
   * Si cualquiera de estos pasos falla, no se lanza el error, el pago
   * ya se ha realizado con éxito en este punto, así que no queremos bloquear ni
   * deshacer la compra por un problema al automatizar el login/perfil.
   *
   * @param paymentIntent - El PaymentIntent confirmado devuelto por Stripe.
   * @returns Nada
   */
  const iniciarSesionTrasRegistro = async (paymentIntent) => {
    try {
      const respuestaLogin = await iniciarSesionDrupal(email, passwordCuenta);
      if (!respuestaLogin.ok) return;
      const datosLogin = await respuestaLogin.json();

      //Creamos y pedimos el Customer de Stripe primero (no depende de Drupal).
      let stripeClientId = null;
      try {
        const resCliente = await fetch('/api/crear-cliente', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, nombre, paymentMethodId: paymentIntent.payment_method }),
        });
        if (resCliente.ok) {
          const datosCliente = await resCliente.json();
          stripeClientId = datosCliente.stripeClientId;
        }
      } catch (error) {
        console.error('No se pudo crear el cliente de Stripe', error);
      }

      try {
        const usuarioNuevo = await obtenerUsuarioPorUid(datosLogin.current_user.uid);
        if (usuarioNuevo) {
          const atributos = { field_nombre_completo: nombre };
          if (stripeClientId) atributos.field_client_id = stripeClientId;
          await actualizarUsuario(usuarioNuevo.id, atributos, datosLogin.csrf_token);
        }
      } catch (error) {
        console.error('La cuenta y el pago están bien, pero no se pudo guardar el nombre o el cliente de Stripe', error);
      }

      // Guardamos la sesión en AuthContext con 'recordar = false' (sesión temporal por defecto).
      iniciarSesion(
        {
          uid: datosLogin.current_user.uid,
          nombre,
          csrf_token: datosLogin.csrf_token,
          logout_token: datosLogin.logout_token,
        },
        false
      );
    } catch (error) {
      console.error('La cuenta se creó pero no se pudo iniciar sesión automáticamente', error);
    }
  };

  /**
   * Manejador del envío del formulario de invitado, si se pidió crear cuenta,
   * valida y la registra antes de cobrar nada, luego confirma el pago con Stripe
   * usando los datos de tarjeta introducidos, y si tiene éxito, inicia sesión y envía el recibo de compra.
   *
   * @param evento - Evento de submit del formulario.
   * @returns Nada
   */
  const manejarPago = async (evento) => {
    evento.preventDefault();
    if (!stripe || !elements) return;

    setMensajeError(null);
    setErrorRegistro('');

    // Si el usuario quiere crear cuenta, validamos sus datos antes de tocar el
    // pago, para no cobrar nada si la validación de la cuenta falla.
    if (quiereRegistrarse) {
      if (!nombre || !email) {
        setErrorRegistro(t('checkout.errorDatosCuenta'));
        return;
      }
      if (passwordCuenta !== confirmarPasswordCuenta) {
        setErrorRegistro(t('registro.errorContraseñas'));
        return;
      }
      if (!validarPassword(passwordCuenta)) {
        setErrorRegistro(t('registro.errorComplejidad'));
        return;
      }
    }

    setCargando(true);

    try {
      // Creamos la cuenta en Drupal antes de cobrar, si el registro falla (por ejemplo,
      // correo ya en uso), no se le llega a cobrar nada al usuario.
      if (quiereRegistrarse) {
        try {
          const respuestaRegistro = await registrarUsuarioDrupal(email, passwordCuenta);
          if (!respuestaRegistro.ok) {
            const datosError = await respuestaRegistro.json();
            const mensaje = (datosError.message || '').toLowerCase();
            if (mensaje.includes('mail') || mensaje.includes('taken') || mensaje.includes('name')) {
              throw new Error(t('registro.errorEmailDuplicado'));
            }
            throw new Error(datosError.message || t('registro.error'));
          }
        } catch (error) {
          setErrorRegistro(error.message);
          setCargando(false);
          return;
        }
      }

      const direccionEnvioFinal = { calle: calleEnvio, ciudad: ciudadEnvio, cp: cpEnvio };

      const datosShipping = {
        name: nombre,
        address: {
          line1: direccionEnvioFinal.calle,
          city: direccionEnvioFinal.ciudad,
          postal_code: direccionEnvioFinal.cp,
          country: 'ES',
        },
      };

      const direccionFacturacion = usarEnvioComoFacturacion ? direccionEnvioFinal : facturacion;
      const datosBilling = {
        name: titularTarjeta,
        email,
        address: {
          line1: direccionFacturacion.calle,
          city: direccionFacturacion.ciudad,
          postal_code: direccionFacturacion.cp,
          country: 'ES',
        },
      };

      const resultado = await stripe.confirmCardPayment(clientSecret, {
        payment_method: { card: elements.getElement(CardNumberElement), billing_details: datosBilling },
        shipping: datosShipping,
      });

      if (resultado.error) {
        setMensajeError(resultado.error.message);
        setCargando(false);
        return;
      }

      if (resultado.paymentIntent.status === 'succeeded') {
        // Avisamos de que el pago ya está confirmado, esto evita que
        // si 'iniciarSesionTrasRegistro' dispara un cambio de sesión que vuelva a
        // renderizar el checkout, se intente inicializar un pago nuevo desde cero.
        alPagoConfirmado();

        if (quiereRegistrarse) await iniciarSesionTrasRegistro(resultado.paymentIntent);

        await enviarReciboCompra({ carrito, email, nombre, direccion: direccionEnvioFinal });

        alCompletarPago();
      } else {
        setMensajeError(t('checkout.errorEstadoPago'));
        setCargando(false);
      }
    } catch (error) {
      console.error('Error al procesar el pago: ', error);
      setMensajeError(t('checkout.errorEstadoPago'));
      setCargando(false);
    }
  };

  return (
    <form onSubmit={manejarPago} className={estilos.formularioPago}>
      <div>
        <ExpressCheckoutElement onConfirm={manejarExpress} />
      </div>

      <div className={estilos.seccionEnvio}>
        <h3 className={estilos.tituloSeccion}>{t('checkout.informacionPersonal')}</h3>

        <div className={estilos.grupoInputEspaciado}>
          <label className={estilos.etiqueta}>{t('checkout.nombreCompleto')}</label>
          <input
            type="text"
            id="nombre"
            className={estilos.inputTexto}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder={t('checkout.nombreCompleto')}
            required
          />
        </div>

        <div className={estilos.grupoInputEspaciado}>
          <label className={estilos.etiqueta}>{t('checkout.correoElectronico')}</label>
          <input
            type="email"
            className={estilos.inputTexto}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('checkout.correoEjemplo')}
            required
          />
        </div>

        <Casilla id="quiereRegistrarse" marcada={quiereRegistrarse} onCambiar={setQuiereRegistrarse} texto={t('checkout.crearCuenta')} />

        {quiereRegistrarse && (
          <>
            <div className={estilos.grupoInputEspaciado}>
              <label className={estilos.etiqueta}>{t('registro.contraseña')}</label>
              <CampoPassword
                className={estilos.inputTexto}
                valor={passwordCuenta}
                onCambiar={setPasswordCuenta}
                placeholder={t('registro.contraseña')}
                requerido={quiereRegistrarse}
              />
              <FuerzaPassword password={passwordCuenta} />
            </div>

            <div className={estilos.grupoInputEspaciado}>
              <label className={estilos.etiqueta}>{t('registro.repetirContraseña')}</label>
              <CampoPassword
                className={estilos.inputTexto}
                valor={confirmarPasswordCuenta}
                onCambiar={setConfirmarPasswordCuenta}
                placeholder={t('registro.repetirContraseña')}
                requerido={quiereRegistrarse}
              />
              <CoincidenciaPassword password={passwordCuenta} confirmarPassword={confirmarPasswordCuenta} />
            </div>

            {errorRegistro && <div className={estilos.mensajeError}>{errorRegistro}</div>}
          </>
        )}
      </div>

      <div className={estilos.seccionEnvio}>
        <h3 className={estilos.tituloSeccion}>{t('checkout.datosEnvio')}</h3>

        <CampoCalle
          valor={calleEnvio}
          onCambiar={setCalleEnvio}
          onSeleccionar={({ calle, ciudad, cp }) => {
            setCalleEnvio(calle);
            setCiudadEnvio(ciudad);
            setCpEnvio(cp);
          }}
        />
        <CamposCiudadCp ciudad={ciudadEnvio} cp={cpEnvio} onCiudad={setCiudadEnvio} onCp={setCpEnvio} />
      </div>

      <div className={estilos.seccionEnvio}>
        <h3 className={estilos.tituloSeccion}>{t('checkout.metodoPago')}</h3>

        <div className={estilos.grupoInputEspaciado}>
          <label className={estilos.etiqueta}>{t('checkout.titularTarjeta')}</label>
          <input
            type="text"
            className={estilos.inputTexto}
            value={titularTarjeta}
            onChange={(e) => setTitularTarjeta(e.target.value)}
            placeholder={t('checkout.nombreCompleto')}
            required
          />
        </div>

        <CamposTarjeta />

        <div>
          <h4 className={estilos.tituloSeccion}>{t('checkout.direccionFacturacion')}</h4>

          <Casilla
            id="usarEnvioComoFacturacion"
            marcada={usarEnvioComoFacturacion}
            onCambiar={setUsarEnvioComoFacturacion}
            texto={t('checkout.usarEnvioFacturacion')}
            estilo={{ marginBottom: '15px' }}
          />

          <CamposFacturacion
            valores={facturacion}
            onCambiar={setFacturacion}
            requerido={!usarEnvioComoFacturacion}
            deshabilitado={usarEnvioComoFacturacion}
          />
        </div>
      </div>

      {mensajeError && <div className={estilos.mensajeError}>{mensajeError}</div>}

      <button type="submit" disabled={!stripe || cargando} className={estilos.botonConfirmar}>
        {cargando ? t('checkout.procesando') : t('checkout.pagar')}
      </button>
    </form>
  );
};

/**
 * CheckoutPage
 * Componente contenedor de toda la página, crea el PaymentIntent, trae los datos
 * del usuario (si hay sesión), y decide qué formulario mostrar (FormularioPersonalizado
 * o FormularioInvitado) dentro del <Elements> provider de Stripe. También pinta la
 * columna de resumen del pedido.
 *
 * @returns Elemento JSX de la página de checkout completa, con formulario y resumen del pedido.
 */
const CheckoutPage = () => {
  const { t } = useTranslation();
  const { carrito, carritoListo, vaciarCarrito } = useContext(CarritoContext);
  const { usuario, sesionLista } = useContext(AuthContext);
  const { language } = useI18next();

  const [clientSecret, setClientSecret] = useState(null);
  const [errorCarga, setErrorCarga] = useState(false);
  const [stripeIdFormulario, setStripeIdFormulario] = useState(null);
  const [direccionesPrevias, setDireccionesPrevias] = useState([]);
  const [userUuid, setUserUuid] = useState(null);
  const [emailUsuarioParaRecibo, setEmailUsuarioParaRecibo] = useState(null);

  // Se pone a 'true' en cuanto el pago se confirma con éxito. A partir de ese
  // momento, el useEffect de inicialización de abajo ya no debe volver a crear
  // un PaymentIntent nuevo ni redirigir a /tienda, pase lo que pase con la sesión o el carrito
  const pagoConfirmado = useRef(false);

  const totalPrecio = calcularTotal(carrito);

  // "Firma" del carrito, una cadena de texto que solo cambia si cambian los
  // productos, cantidades o precios reales del carrito, no si simplemente cambia
  // la referencia del array. Se usa como dependencia del useEffect de abajo para
  // no recrear el PaymentIntent sin motivo.
  const firmaCarrito = useMemo(
    () => JSON.stringify(carrito.map((item) => [claveItem(item), item.precio, item.cantidad])),
    [carrito]
  );

  // Marca que el pago ya se ha confirmado.
  const alPagoConfirmado = () => {
    pagoConfirmado.current = true;
  };

  /**
   * Se ejecuta cuando todo el proceso de compra ha terminado con éxito, vacía el
   * carrito y navega a la página de éxito, pasándole 'state: { pago: true }' para
   * que esa página sepa que se llegó aquí desde una compra real.
   * @returns Nada
   */
  const alCompletarPago = () => {
    pagoConfirmado.current = true;
    vaciarCarrito();
    navigate(rutaIdioma('/exito', language), { state: { pago: true } });
  };

  // Efecto principal de la página, crea el PaymentIntent en el servidor en cuanto
  // tenemos el carrito y la sesión ya cargados, y trae los datos del usuario (si
  // hay sesión) necesarios para precargar el formulario personalizado.
  useEffect(() => {
    // Esperamos a que tanto el carrito (localStorage) como la sesión (AuthContext)
    // hayan terminado de cargarse antes de decidir nada, y si el pago ya se
    // ha confirmado, no hacemos absolutamente nada más en este efecto.
    if (!carritoListo || !sesionLista || pagoConfirmado.current) return undefined;

    if (carrito.length === 0) {
      navigate(rutaIdioma('/tienda', language));
      return undefined;
    }

    // Variable de cancelación, si el efecto se vuelve a ejecutar (cambia el
    // carrito/idioma/usuario) antes de que termine esta inicialización, evitamos
    // aplicar un resultado "viejo" sobre el estado.
    let cancelado = false;

    const inicializarPago = async () => {
      setClientSecret(null);
      setErrorCarga(false);

      try {
        let emailUsuario = null;
        let nombreUsuario = null;
        let stripeClientId = null;
        let uuid = null;

        // Si hay sesión iniciada, recuperamos sus datos de Drupal (email,
        // direcciones guardadas, stripeClientId...). Si no hay usuario, estas
        // variables se quedan a null y seguimos el flujo como invitado.
        if (usuario) {
          const usuarioDrupal = await obtenerUsuarioPorUid(usuario.uid);
          if (cancelado) return;
          if (usuarioDrupal) {
            uuid = usuarioDrupal.id;
            emailUsuario = usuarioDrupal.attributes.mail;
            nombreUsuario = usuario.nombre;
            stripeClientId = usuarioDrupal.attributes.field_client_id;

            setEmailUsuarioParaRecibo(emailUsuario);
            setDireccionesPrevias(parsearDirecciones(usuarioDrupal.attributes.field_direccion));
            setUserUuid(uuid);
            setStripeIdFormulario(stripeClientId);
          }
        }

        // Pedimos al servidor que cree el PaymentIntent (y, si hace falta, el
        // Customer de Stripe) para el importe actual del carrito.
        const resStripe = await fetch('/api/crear-sesion-pago', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ carrito, email: emailUsuario, nombre: nombreUsuario, stripeClientId }),
        });
        const dataStripe = await resStripe.json();
        if (cancelado) return;

        if (!resStripe.ok || !dataStripe.clientSecret) {
          throw new Error(dataStripe.error || 'Respuesta de pago no válida');
        }
        setClientSecret(dataStripe.clientSecret);

        // Si el servidor creó un Customer de Stripe nuevo para este usuario (no
        // tenía uno todavía), lo guardamos en su perfil de Drupal para reutilizarlo
        // en futuras compras.
        if (dataStripe.nuevoStripeClientId && uuid && usuario) {
          await actualizarUsuario(uuid, { field_client_id: dataStripe.nuevoStripeClientId }, usuario.csrf_token);
        }
      } catch (error) {
        console.error('Error conectando con el servidor', error);
        if (!cancelado) setErrorCarga(true);
      }
    };

    inicializarPago();
    return () => {
      cancelado = true;
    };
    // Solo queremos reiniciar el proceso de pago si cambia el contenido real del
    // carrito (firmaCarrito), el idioma o el usuario logueado, no en cada render.
  }, [carritoListo, sesionLista, firmaCarrito, language, usuario?.uid]);

  return (
    <Layout>
      <div className={estilos.layoutCheckout}>
        <div className={estilos.columnaPago}>
          <h1 className={estilos.titulo}>{t('checkout.pagoSeguro')}</h1>
          {errorCarga ? (
            <div className={estilos.mensajeError}>{t('checkout.errorInicializar')}</div>
          ) : clientSecret && stripePromise ? (
            <Elements key={clientSecret} stripe={stripePromise} options={{ clientSecret }}>
              {usuario ? (
                <FormularioPersonalizado
                  clientSecret={clientSecret}
                  stripeClientId={stripeIdFormulario}
                  direccionesPrevias={direccionesPrevias}
                  userUuid={userUuid}
                  emailUsuario={emailUsuarioParaRecibo}
                  alCompletarPago={alCompletarPago}
                />
              ) : (
                <FormularioInvitado
                  clientSecret={clientSecret}
                  alPagoConfirmado={alPagoConfirmado}
                  alCompletarPago={alCompletarPago}
                />
              )}
            </Elements>
          ) : (
            <p>{t('checkout.cargando')}</p>
          )}
        </div>

        <div className={estilos.columnaResumen}>
          <h2>{t('checkout.resumenPedido')}</h2>
          <div>
            {carrito.map((item) => (
              <div key={claveItem(item)} className={estilos.itemResumen}>
                <div className={estilos.itemInfo}>
                  <strong>{item.nombre}</strong>
                  <p>
                    {t('checkout.cantidad')} {item.cantidad}
                  </p>
                </div>
                <div>{(item.cantidad * parseFloat(item.precio)).toFixed(2)}€</div>
              </div>
            ))}
          </div>
          <div className={estilos.totalResumen}>
            <p>{t('checkout.total')}</p>
            <p>{totalPrecio.toFixed(2)}€</p>
          </div>
        </div>
      </div>
    </Layout>
  );
};

// Query, solo trae las traducciones i18n necesarias para esta página.
export const query = graphql`
  query ($language: String!) {
    locales: allLocale(filter: { language: { eq: $language } }) {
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

export default CheckoutPage;
