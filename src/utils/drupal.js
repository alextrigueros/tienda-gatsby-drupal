/**
 * src/utils/drupal.js
 * 
 * Funciones de ayuda para hablar directamente con la API REST/JSON:API de Drupal
 * desde el navegador (login, logout, registro y gestión del usuario).
 *
 * Todas las URLs se construyen a partir de DRUPAL_URL (ver src/config.js) para no
 * repetir la URL base por todo el código. La mayoría de peticiones usan
 * "credentials: 'include'" para que el navegador envíe/reciba la cookie de sesión
 * de Drupal (necesaria porque Drupal basa la autenticación en cookies).
 */
import { DRUPAL_URL } from '../config';

/** Cabecera Accept/Content-Type estándar para peticiones a la API JSON:API de Drupal. */
const ACCEPT_JSONAPI = 'application/vnd.api+json';

/**
 * Construye una URL completa hacia Drupal a partir de una ruta relativa.
 * @param ruta - Ruta relativa, (por ejemplo, '/user/login?_format=json').
 * @returns URL absoluta, (por ejemplo, 'https://mi-drupal.test/user/login?_format=json').
 */
export const urlDrupal = (ruta) => `${DRUPAL_URL}${ruta}`;

/**
 * Inicia sesión en Drupal con correo y contraseña usando el endpoint nativo de login.
 * Si la petición tiene éxito, Drupal responde con un JSON que incluye, entre otros
 * datos, el 'csrf_token' y el 'logout_token' del usuario, y además fija la cookie de
 * sesión en el navegador (gracias a "credentials: 'include'").
 *
 * @param correo - Email del usuario (Drupal lo usa como 'name').
 * @param contraseña - Contraseña en texto plano (viaja por HTTPS).
 * @returns La respuesta sin procesar.
 */
export const iniciarSesionDrupal = (correo, contraseña) =>
  fetch(urlDrupal('/user/login?_format=json'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ name: correo, pass: contraseña }),
  });

/**
 * Cierra la sesión del usuario en Drupal (invalida la cookie en el servidor).
 * Requiere el 'logout_token' y el 'csrf_token' que Drupal devuelve al iniciar sesión.
 *
 * @param logout_token - Token de un solo uso para cerrar sesión, emitido por Drupal al hacer login.
 * @param csrf_token - Token CSRF del usuario, para autorizar la petición POST.
 * @returns La respuesta sin procesar.
 */
export const cerrarSesionDrupal = ({ logout_token, csrf_token }) =>
  fetch(urlDrupal(`/user/logout?_format=json&token=${logout_token}`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf_token },
    credentials: 'include',
  });

/**
 * Registra una cuenta nueva en Drupal (endpoint nativo de registro de usuario).
 * Nótese que aquí se usa el correo también como nombre de usuario (`name`).
 *
 * @param correo - Email con el que se registra el usuario.
 * @param contraseña - Contraseña elegida por el usuario.
 * @returns La respuesta sin procesar.
 */
export const registrarUsuarioDrupal = (correo, contraseña) =>
  fetch(urlDrupal('/user/register?_format=json'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: { value: correo },
      mail: { value: correo },
      pass: { value: contraseña },
    }),
  });

/**
 * Busca el recurso JSON:API completo de un usuario a partir de su 'uid' interno de
 * Drupal (el que viene en la respuesta de login, distinto del 'uuid' que exige la
 * API JSON:API para las peticiones PATCH/DELETE).
 *
 * @param uid - uid interno de Drupal del usuario a buscar.
 * @returns El primer recurso JSON:API encontrado (con 'id'
 *   = uuid), o null si la petición falla o no hay resultados.
 */
export const obtenerUsuarioPorUid = async (uid) => {
  const respuesta = await fetch(urlDrupal(`/jsonapi/user/user?filter[drupal_internal__uid]=${uid}`), {
    headers: { Accept: ACCEPT_JSONAPI },
    credentials: 'include',
  });
  if (!respuesta.ok) return null;
  const json = await respuesta.json();
  return json.data && json.data.length > 0 ? json.data[0] : null;
};

/**
 * Actualiza solo los campos indicados de un usuario a través de
 * JSON:API. Al ser PATCH, los campos que no se incluyan en 'atributos' no se tocan.
 *
 * @param uuid - UUID (JSON:API) del usuario a actualizar.
 * @param atributos - Campos de Drupal a actualizar.
 * @param csrfToken - Token CSRF del usuario autenticado, obligatorio para peticiones de escritura.
 * @returns La respuesta sin procesar.
 */
export const actualizarUsuario = (uuid, atributos, csrfToken) =>
  fetch(urlDrupal(`/jsonapi/user/user/${uuid}`), {
    method: 'PATCH',
    headers: { Accept: ACCEPT_JSONAPI, 'Content-Type': ACCEPT_JSONAPI, 'X-CSRF-Token': csrfToken },
    credentials: 'include',
    body: JSON.stringify({ data: { type: 'user--user', id: uuid, attributes: atributos } }),
  });

/**
 * Elimina (DELETE) la cuenta de un usuario a través de JSON:API.
 *
 * @param uuid - UUID (JSON:API) del usuario a eliminar.
 * @param csrfToken - Token CSRF del usuario autenticado.
 * @returns La respuesta sin procesar.
 */
export const eliminarUsuario = (uuid, csrfToken) =>
  fetch(urlDrupal(`/jsonapi/user/user/${uuid}`), {
    method: 'DELETE',
    headers: { Accept: ACCEPT_JSONAPI, 'Content-Type': ACCEPT_JSONAPI, 'X-CSRF-Token': csrfToken },
    credentials: 'include',
  });

/**
 * Parsea el contenido del campo 'field_direccion' del usuario, que guarda un JSON
 * de texto con sus direcciones.
 *
 * Por compatibilidad admite dos formatos:
 *  - Formato antiguo: un único objeto de dirección (no array). Se envuelve en un
 *    array de un elemento y se le asigna un 'id' provisional basado en la fecha actual,
 *    ya que el formato antiguo no guardaba id.
 *  - Formato actual: un array de objetos de dirección (cada uno ya con su propio 'id').
 *
 * Nunca lanza una excepción, ante cualquier problema de parseo devuelve un array vacío.
 *
 * @param texto - Contenido crudo (JSON en texto) del campo field_direccion.
 * @returns  Array de direcciones (vacío si no hay datos o son inválidos).
 */
export const parsearDirecciones = (texto) => {
  if (!texto) return [];
  try {
    const valor = JSON.parse(texto);
    if (Array.isArray(valor)) return valor;
    return valor && typeof valor === 'object' ? [{ ...valor, id: Date.now().toString() }] : [];
  } catch (error) {
    console.error('Error al leer las direcciones guardadas: ', error);
    return [];
  }
};
