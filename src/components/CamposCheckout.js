/**
 * src/components/CamposCheckout.js
 *
 * Conjunto de campos de formulario reutilizados por la página de checkout
 * autocompletado de dirección con Nominatim, ciudad +
 * código postal, campos de tarjeta de Stripe Elements, y dirección de facturación.
 */
import * as React from 'react';
import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'gatsby-plugin-react-i18next';
import { CardNumberElement, CardExpiryElement, CardCvcElement } from '@stripe/react-stripe-js';
import * as estilos from './checkout.module.css';

/**
 * Opciones de estilo para los campos de tarjeta de Stripe Elements. Stripe pinta
 * estos campos dentro de un <iframe> aislado por seguridad, así que su aspecto NO se puede controlar
 * con CSS normal, hay que pasárselo como este objeto de configuración.
 */
export const opcionesIframe = {
  style: {
    base: {
      fontSize: '16px',
      color: '#333333',
      fontFamily: 'system-ui',
      '::placeholder': { color: '#aaaaaa' },
    },
    invalid: { color: '#ff4d4f' },
  },
};

/**
 * CampoCalle
 * Campo de texto para la calle con autocompletado de direcciones usando la API
 * pública de Nominatim (OpenStreetMap). Mientras el usuario escribe, espera 500ms 
 * antes de lanzar la búsqueda, para no saturar la API con una petición por cada tecla.
 *
 * @param valor - Texto actual del campo (controlado por el padre).
 * @param onCambiar - Evento que se dispara al cambiar el valor del campo, recibe el nuevo texto.
 * @param onSeleccionar - Evento que se dispara al seleccionar una sugerencia de la lista.
 * @param requerido=true - Si el campo es obligatorio, lo iniciamos como requerido.
 * @returns Objeto JSX de campo de calle con autocompletado de direcciones.
 */
export const CampoCalle = ({ valor, onCambiar, onSeleccionar, requerido = true }) => {
  const { t } = useTranslation();

  const [sugerencias, setSugerencias] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [mostrar, setMostrar] = useState(false);
  const [sinResultados, setSinResultados] = useState(false);
  // useRef en vez de useState porque estos valores (id de timeout y controlador de
  // fetch) no deben provocar un re-render al cambiar, solo necesitan "sobrevivir"
  // entre renders para poder cancelarlos más tarde.
  const temporizador = useRef(null);
  const controlador = useRef(null);

  /**
   * Cancela cualquier búsqueda pendiente, el temporizador de la espera de la API
   * y la petición fetch en curso (si ya se había lanzado).
   */
  const cancelarBusquedaPendiente = () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    if (controlador.current) controlador.current.abort();
  };

  // Si el componente se desmonta mientras hay una búsqueda en marcha, la cancelamos
  // para evitar actualizaciones de estado sobre un componente ya desmontado.
  useEffect(() => cancelarBusquedaPendiente, []);

  /**
   * Manejador del evento onChange del input de calle, actualiza el valor hacia el
   * padre inmediatamente, pero retrasa 500ms el lanzamiento de la búsqueda.
   *
   * @param texto - Nuevo texto introducido por el usuario.
   */
  const manejarCambio = (texto) => {
    onCambiar(texto);
    setMostrar(true);
    setSinResultados(false);
    setBuscando(false);
    cancelarBusquedaPendiente();

    // Con menos de 4 caracteres no merece la pena buscar.
    if (texto.trim().length < 4) {
      setSugerencias([]);
      return;
    }

    temporizador.current = setTimeout(async () => {
      controlador.current = new AbortController();
      setBuscando(true);
      try {
        const respuesta = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=es&q=${encodeURIComponent(texto)}`,
          { signal: controlador.current.signal }
        );
        if (respuesta.ok) {
          const resultados = await respuesta.json();
          setSugerencias(resultados);
          setSinResultados(resultados.length === 0);
        } else {
          setSugerencias([]);
          setSinResultados(true);
        }
        setBuscando(false);
      } catch (error) {
        // Si la búsqueda se canceló a propósito (nueva pulsación o desmontaje),
        // el propio fetch lanza un 'AbortError', lo ignoramos silenciosamente.
        if (error.name === 'AbortError') return;
        console.error('Error buscando direcciones en Nominatim: ', error);
        setSugerencias([]);
        setSinResultados(true);
        setBuscando(false);
      }
    }, 500);
  };

  /**
   * Se ejecuta al hacer clic en una sugerencia de la lista, extrae calle, ciudad y
   * código postal de la estructura '1address' que devuelve Nominatim y se lo pasa
   * al padre ya separados a través de 'onSeleccionar'.
   *
   * @param resultado - Un resultado individual de la API de Nominatim.
   */
  const manejarSeleccion = (resultado) => {
    const direccion = resultado.address || {};
    onSeleccionar({
      calle: [direccion.road, direccion.house_number].filter(Boolean).join(', ') || resultado.display_name,
      ciudad: direccion.city || direccion.town || direccion.village || direccion.municipality || '',
      cp: direccion.postcode || '',
    });
    cancelarBusquedaPendiente();
    setBuscando(false);
    setSugerencias([]);
    setMostrar(false);
  };

  return (
    <div className={`${estilos.grupoInputEspaciado} ${estilos.campoDireccionContenedor}`}>
      <label className={estilos.etiqueta}>{t('checkout.calle')}</label>
      <input
        type="text"
        className={estilos.inputTexto}
        value={valor}
        onChange={(e) => manejarCambio(e.target.value)}
        onFocus={() => setMostrar(sugerencias.length > 0 || sinResultados)}
        // Retrasamos el cierre del desplegable 150ms para que el clic en una
        // sugerencia pueda llegar a dispararse antes
        // de que el blur la oculte.
        onBlur={() => setTimeout(() => setMostrar(false), 150)}
        placeholder={t('checkout.calleEjemplo')}
        required={requerido}
        autoComplete="off"
      />

      {mostrar && (buscando || sugerencias.length > 0 || sinResultados) && (
        <div className={estilos.sugerenciasDireccion}>
          {buscando ? (
            <div className={estilos.sugerenciaCargando}>{t('checkout.buscandoDireccion')}</div>
          ) : sinResultados ? (
            <div className={estilos.sugerenciaCargando}>{t('checkout.direccionNoEncontrada')}</div>
          ) : (
            sugerencias.map((resultado) => (
              <div
                key={resultado.place_id}
                // onMouseDown + preventDefault, se dispara antes que el
                // onBlur del input, así evitamos que el desplegable se cierre antes
                // de poder registrar el clic sobre la sugerencia.
                onMouseDown={(e) => {
                  e.preventDefault();
                  manejarSeleccion(resultado);
                }}
                className={estilos.sugerenciaItem}
              >
                {resultado.display_name}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

/**
 * CamposCiudadCp
 * Fila con dos campos lado a lado, ciudad y código postal.
 *
 * @param ciudad - Valor actual del campo ciudad.
 * @param cp - Valor actual del campo código postal.
 * @param onCiudad - Recibe el nuevo valor de ciudad cuando el usuario lo cambia.
 * @param onCp - Recibe el nuevo valor de código postal cuando el usuario lo cambia.
 * @param requerido=true - Si los campos son obligatorios, lo iniciamos como requerido.
 * @param deshabilitado=false - Si los campos están deshabilitados.
 * @returns Componente JSX con dos campos de texto lado a lado, ciudad y código postal.
 */
export const CamposCiudadCp = ({ ciudad, cp, onCiudad, onCp, requerido = true, deshabilitado = false }) => {
  const { t } = useTranslation();
  return (
    <div className={estilos.filaDividida}>
      <div className={estilos.mitad}>
        <label className={estilos.etiqueta}>{t('checkout.ciudad')}</label>
        <input
          type="text"
          className={estilos.inputTexto}
          value={ciudad}
          onChange={(e) => onCiudad(e.target.value)}
          placeholder={t('checkout.ciudad')}
          required={requerido}
          disabled={deshabilitado}
        />
      </div>
      <div className={estilos.mitad}>
        <label className={estilos.etiqueta}>{t('checkout.cp')}</label>
        <input
          type="text"
          className={estilos.inputTexto}
          value={cp}
          onChange={(e) => onCp(e.target.value)}
          placeholder={t('checkout.cp')}
          required={requerido}
          disabled={deshabilitado}
        />
      </div>
    </div>
  );
};

/**
 * CamposTarjeta
 * Agrupa los tres <iframe> de Stripe Elements necesarios para capturar los datos
 * de la tarjeta (número, caducidad y CVC) sin que esos datos pasen nunca por nuestro propio código.
 * No recibe props: Stripe gestiona internamente el estado de estos campos a través del <Elements> provider.
 *
 * @returns Componente JSX con los tres campos de tarjeta de Stripe Elements.
 */
export const CamposTarjeta = () => {
  const { t } = useTranslation();
  return (
    <>
      <div className={estilos.grupoInputEspaciado}>
        <label className={estilos.etiqueta}>{t('checkout.numeroTarjeta')}</label>
        <div className={estilos.cajaStripe}>
          <CardNumberElement options={opcionesIframe} />
        </div>
      </div>

      <div className={estilos.filaDividida}>
        <div className={estilos.mitad}>
          <label className={estilos.etiqueta}>{t('checkout.caducidad')}</label>
          <div className={estilos.cajaStripe}>
            <CardExpiryElement options={opcionesIframe} />
          </div>
        </div>

        <div className={estilos.mitad}>
          <label className={estilos.etiqueta}>{t('checkout.cvc')}</label>
          <div className={estilos.cajaStripe}>
            <CardCvcElement options={opcionesIframe} />
          </div>
        </div>
      </div>
    </>
  );
};

/**
 * CamposFacturacion
 * Campos de dirección de facturación (calle, ciudad, CP). Se deshabilitan cuando
 * el usuario marca la opción de "usar la misma dirección que la de envío" en el formulario padre
 *
 * @param valores - (calle, ciudad, cp) actuales de facturación.
 * @param onCambiar - Recibe un objeto con los nuevos valores de facturación cuando el usuario cambia alguno de los campos.
 * @param deshabilitado - Si los campos están deshabilitados (misma dirección que envío).
 * @param requerido - Si los campos son obligatorios.
 * @returns Componente JSX con los campos de dirección de facturación.
 */
export const CamposFacturacion = ({ valores, onCambiar, deshabilitado, requerido }) => {
  const { t } = useTranslation();
  return (
    <>
      <div className={estilos.grupoInputEspaciado}>
        <label className={estilos.etiqueta}>{t('checkout.calleFacturacion')}</label>
        <input
          type="text"
          className={estilos.inputTexto}
          value={valores.calle}
          onChange={(e) => onCambiar({ ...valores, calle: e.target.value })}
          placeholder={t('checkout.calleEjemplo')}
          required={requerido}
          disabled={deshabilitado}
        />
      </div>
      <CamposCiudadCp
        ciudad={valores.ciudad}
        cp={valores.cp}
        onCiudad={(ciudad) => onCambiar({ ...valores, ciudad })}
        onCp={(cp) => onCambiar({ ...valores, cp })}
        requerido={requerido}
        deshabilitado={deshabilitado}
      />
    </>
  );
};
