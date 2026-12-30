/**
 * src/components/CampoPassword.js
 * 
 * Campo de contraseña reutilizable con un botón para mostrar/ocultar el texto
 * introducido (icono de candado). Lo usan los formularios de login, registro y checkout.
 */
import * as React from 'react';
import { useState } from 'react';
import { useTranslation } from 'gatsby-plugin-react-i18next';
import * as estilosLogin from './login.module.css';

/**
 * CampoPassword
 * Input de tipo contraseña controlado desde fuera (componente "controlado", el valor
 * y el cambio los gestiona el padre), con un botón que alterna entre mostrar el
 * texto en claro (type="text") u oculto (type="password").
 *
 * @param valor - Valor actual del campo (estado controlado por el padre).
 * @param onCambiar - Callback invocado con el nuevo texto cada vez que el usuario escribe.
 * @param placeholder - Texto de ayuda a mostrar cuando el campo está vacío.
 * @param requerido=true - Si el campo es obligatorio en el formulario, lo empezamos como requerido.
 * @param className - Clase CSS alternativa para el input, si no se indica, usa el estilo por defecto.
 * @returns Componente en JSX que representa un campo de contraseña con funcionalidad de mostrar/ocultar.
 */
const CampoPassword = ({ valor, onCambiar, placeholder, requerido = true, className }) => {
  const { t } = useTranslation();
  // Controla si la contraseña se muestra en texto plano o se oculta.
  const [visible, setVisible] = useState(false);

  return (
    <div className={estilosLogin.contenedorPassword}>
      <input
        type={visible ? 'text' : 'password'}
        className={className || estilosLogin.inputLogin}
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        placeholder={placeholder}
        required={requerido}
      />
      <button
        type="button"
        className={estilosLogin.botonOjo}
        onClick={() => setVisible(!visible)}
        aria-label={t('login.mostrarPassword')}
      >
        {visible ? '🔓' : '🔒'}
      </button>
    </div>
  );
};

export default CampoPassword;
