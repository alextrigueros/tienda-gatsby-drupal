/**
 * src/pages/login.js
 * 
 * Página de inicio de sesión. Envía las credenciales al endpoint nativo de login
 * de Drupal y, si son correctas, guarda la sesión en AuthContext y redirige a la
 * portada.
 */
import * as React from 'react';
import { useState, useContext } from 'react';
import Layout from '../components/Layout';
import CampoPassword from '../components/CampoPassword';
import { AuthContext } from '../context/AuthContext';
import { navigate, graphql } from 'gatsby';
import { useTranslation, useI18next } from 'gatsby-plugin-react-i18next';
import * as estilos from '../components/login.module.css';
import { iniciarSesionDrupal, obtenerUsuarioPorUid } from '../utils/drupal';
import { rutaIdioma } from '../utils/rutas';

/**
 * LoginPage
 * @returns Elemento JSX de la página de login, con formulario de inicio de sesión y mensajes de error.
 */
const LoginPage = () => {
  const { t } = useTranslation();
  const { language } = useI18next();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recordar, setRecordar] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const { iniciarSesion } = useContext(AuthContext);

  /**
   * Manejador del envío del formulario de login, autentica contra Drupal, resuelve
   * el nombre completo del usuario (si lo tiene guardado) y, si todo va bien, guarda
   * la sesión y redirige a la portada.
   *
   * @param e - Evento de submit del formulario.
   * @returns Nada, o errores que se muestran al usuario en caso de fallo.
   */
  const manejarLogin = async (e) => {
    e.preventDefault();
    setError('');
    setCargando(true);

    try {
      // El nombre de usuario de Drupal es, internamente, el propio correo electrónico.
      const respuesta = await iniciarSesionDrupal(email, password);

      // Si Drupal responde con un error de credenciales (400/401/403), mostramos un
      // mensaje específico, para cualquier otro código de error usamos uno genérico.
      if (!respuesta.ok) {
        const esErrorDeCredenciales = [400, 401, 403].includes(respuesta.status);
        throw new Error(esErrorDeCredenciales ? t('login.errorCredenciales') : t('login.errorGenerico'));
      }

      const datos = await respuesta.json();

      // Drupal nos devuelve el correo como "username", para
      // mostrar algo más amigable buscamos el campo field_nombre_completo del usuario,
      // si lo tiene guardado. Si esta búsqueda falla, no bloqueamos el login, seguimos
      // con el correo como nombre a mostrar.
      let nombreParaMostrar = datos.current_user.name;
      try {
        const usuarioDrupal = await obtenerUsuarioPorUid(datos.current_user.uid);
        const nombreGuardado = usuarioDrupal?.attributes?.field_nombre_completo;
        if (nombreGuardado) nombreParaMostrar = nombreGuardado;
      } catch (errorNombre) {
        console.error('No se pudo recuperar el nombre para mostrar: ', errorNombre);
      }

      // Guardamos en AuthContext los datos devueltos por Drupal, necesarios para
      // futuras peticiones autenticadas (csrf_token) y para poder cerrar sesión (logout_token).
      iniciarSesion(
        {
          uid: datos.current_user.uid,
          nombre: nombreParaMostrar,
          csrf_token: datos.csrf_token,
          logout_token: datos.logout_token,
        },
        recordar
      );

      navigate(rutaIdioma('/', language));
    } catch (errorLogin) {
      // Si Drupal no responde en absoluto (servidor caído...), fetch
      // lanza un TypeError con un mensaje técnico poco útil para el usuario, en ese
      // caso mostramos un mensaje de error genérico en su lugar.
      setError(errorLogin instanceof TypeError ? t('login.errorGenerico') : errorLogin.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <Layout>
      <div className={estilos.contenedorLogin}>
        <h2>{t('login.titulo')}</h2>
        <form onSubmit={manejarLogin} className={estilos.formularioLogin}>
          <input
            type="email"
            placeholder={t('login.correo', 'Correo electrónico')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={estilos.inputLogin}
          />
          <CampoPassword valor={password} onCambiar={setPassword} placeholder={t('login.contraseña')} />

          <label className={estilos.casilla}>
            <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
            <span className={estilos.casillatexto}>{t('login.recordar')}</span>
          </label>

          {error && <p className={estilos.mensajeError}>{error}</p>}

          <button type="submit" disabled={cargando} className={estilos.botonLogin}>
            {cargando ? t('login.comprobando') : t('login.entrar')}
          </button>
        </form>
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

export default LoginPage;
