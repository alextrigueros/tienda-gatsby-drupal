/**
 * src/pages/registro.js
 *
 * Página de registro de nueva cuenta. Crea el usuario en Drupal,
 * valida la contraseña, y guarda el "nombre para mostrar".
 */
import * as React from 'react';
import { useState } from 'react';
import Layout from '../components/Layout';
import CampoPassword from '../components/CampoPassword';
import { navigate, graphql } from 'gatsby';
import { useTranslation, useI18next, Link } from 'gatsby-plugin-react-i18next';
import * as estilos from '../components/login.module.css';
import { FuerzaPassword, CoincidenciaPassword } from '../components/IndicadorPassword';
import { validarPassword } from '../utils/password';
import { rutaIdioma } from '../utils/rutas';
import {
  iniciarSesionDrupal,
  cerrarSesionDrupal,
  registrarUsuarioDrupal,
  obtenerUsuarioPorUid,
  actualizarUsuario,
} from '../utils/drupal';

/**
 * RegistroPage
 * @returns Elemento JSX que representa la página de registro de nueva cuenta.
 */
const RegistroPage = () => {
  const { t } = useTranslation();
  const { language } = useI18next();

  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [mensajeExito, setMensajeExito] = useState('');

  /**
   * El endpoint de registro de Drupal no permite indicar campos
   * personalizados como field_nombre_completo directamente. Por eso, tras crear la
   * cuenta, iniciamos sesión brevemente solo para poder hacer el PATCH que guarda
   * el nombre elegido, y cerramos esa sesión inmediatamente después, el usuario
   * seguirá teniendo que iniciar sesión después.
   *
   * @param correo - Email con el que se registró la cuenta.
   * @param contraseña - Contraseña elegida.
   * @param nombreMostrar - Nombre que el usuario quiere que se le muestre.
   * @returns Nada
   */
  const guardarNombreParaMostrar = async (correo, contraseña, nombreMostrar) => {
    try {
      const resLogin = await iniciarSesionDrupal(correo, contraseña);
      if (!resLogin.ok) return;
      const datosLogin = await resLogin.json();

      const usuarioDrupal = await obtenerUsuarioPorUid(datosLogin.current_user.uid);
      if (usuarioDrupal) {
        await actualizarUsuario(usuarioDrupal.id, { field_nombre_completo: nombreMostrar }, datosLogin.csrf_token);
      }

      if (datosLogin.logout_token) {
        await cerrarSesionDrupal(datosLogin);
      }
    } catch (errorNombre) {
      console.error('No se pudo guardar el nombre para mostrar: ', errorNombre);
    }
  };

  /**
   * Manejador del envío del formulario de registro, valida contraseñas, crea la
   * cuenta en Drupal, guarda el nombre para mostrar y redirige al login tras
   * mostrar un mensaje de éxito.
   *
   * @param e - Evento de submit del formulario.
   * @returns Nada
   */
  const manejarRegistro = async (e) => {
    e.preventDefault();
    setError('');

    // Confirmamos que las dos contraseñas coincidan.
    if (password !== confirmarPassword) {
      setError(t('registro.errorContraseñas', 'Las contraseñas no coinciden.'));
      return;
    }

    // Comprobamos que la contraseña cumple el mínimo de complejidad exigido.
    if (!validarPassword(password)) {
      setError(t('registro.errorComplejidad'));
      return;
    }

    setCargando(true);

    try {
      const respuesta = await registrarUsuarioDrupal(email, password);

      if (!respuesta.ok) {
        const data = await respuesta.json();
        // Drupal no siempre distingue de forma clara y traducible un error de "email
        // ya registrado" detectamos esta situación buscando palabras clave típicas
        // en el mensaje de error que devuelve, y mostramos un texto más claro.
        const mensaje = (data.message || '').toLowerCase();
        if (mensaje.includes('mail') || mensaje.includes('taken') || mensaje.includes('name')) {
          throw new Error(t('registro.errorEmailDuplicado'));
        }
        throw new Error(data.message || t('registro.error'));
      }

      await guardarNombreParaMostrar(email, password, nombre);

      setMensajeExito(t('registro.mensaje'));

      // Si el registro fue exitoso, esperamos 1 segundo y le redirigimos a la página de login.
      setTimeout(() => {
        navigate(rutaIdioma('/login', language));
      }, 1000);
    } catch (errorRegistro) {
      setError(errorRegistro instanceof TypeError ? t('registro.error') : errorRegistro.message);
      setCargando(false);
    }
  };

  return (
    <Layout>
      {mensajeExito && <div className={estilos.añadido}>{mensajeExito}</div>}
      <div className={estilos.contenedorLogin}>
        <h2>{t('registro.titulo')}</h2>
        <form onSubmit={manejarRegistro} className={estilos.formularioLogin}>
          <input
            type="text"
            placeholder={t('registro.nombre', 'Nombre para mostrar')}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
            className={estilos.inputLogin}
          />
          <input
            type="email"
            placeholder={t('registro.email')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={estilos.inputLogin}
          />
          <CampoPassword valor={password} onCambiar={setPassword} placeholder={t('registro.contraseña')} />

          <FuerzaPassword password={password} />

          <CampoPassword
            valor={confirmarPassword}
            onCambiar={setConfirmarPassword}
            placeholder={t('registro.repetirContraseña')}
          />

          <CoincidenciaPassword password={password} confirmarPassword={confirmarPassword} />

          {error && <p className={estilos.mensajeError}>{error}</p>}

          <button type="submit" disabled={cargando} className={estilos.botonLogin}>
            {cargando ? t('registro.creando') : t('registro.registrarse')}
          </button>
        </form>
        <div>
          <p>
            {t('registro.tienesCuenta')} <Link to="/login">{t('registro.iniciaSesion')}</Link>
          </p>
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

export default RegistroPage;
