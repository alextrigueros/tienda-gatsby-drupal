/**
 * src/components/IndicadorPassword.js
 * 
 * Dos componentes de feedback visual para el formulario de registro
 * (y checkout, cuando se crea una cuenta nueva), una barra de "fuerza" de la
 * contraseña y un aviso de si la confirmación coincide con ella.
 */
import * as React from 'react';
import { useTranslation } from 'gatsby-plugin-react-i18next';
import * as estilos from './login.module.css';
import { calcularPuntuacion } from '../utils/password';

/**
 * FuerzaPassword
 * Barra de progreso que cambia de longitud y de color según la puntuación de
 * fuerza de la contraseña, junto con un texto descriptivo.
 *
 * @param password - Contraseña actual introducida por el usuario.
 * @returns El indicador, o null si el campo de contraseña está vacío.
 */
export const FuerzaPassword = ({ password }) => {
    const { t } = useTranslation();

    // Si todavía no se ha escrito nada, no mostramos ningún indicador.
    if (!password) return null;

    const puntuacion = calcularPuntuacion(password);

    // Por defecto puntuación baja, se va ajustando el
    // nivel y el color según la puntuación obtenida (de 0 a 5).
    let nivel = t('registro.fuerzaMuyDebil', 'Muy débil');
    let color = '#ff4d4f';
    if (puntuacion >= 5) {
        nivel = t('registro.fuerzaFuerte', 'Fuerte');
        color = '#2e9e44';
    } else if (puntuacion === 4) {
        nivel = t('registro.fuerzaAceptable', 'Aceptable');
        color = '#8bc34a';
    } else if (puntuacion >= 2) {
        nivel = t('registro.fuerzaDebil', 'Débil');
        color = '#ffa726';
    }

    return (
        <div className={estilos.indicadorPassword}>
            <div className={estilos.barraFuerzaFondo}>
                <div
                    className={estilos.barraFuerzaRelleno}
                    style={{ width: `${(puntuacion / 5) * 100}%`, backgroundColor: color }}
                />
            </div>
            <span className={estilos.textoFuerza} style={{ color }}>{nivel}</span>
        </div>
    );
};

/**
 * CoincidenciaPassword
 * Muestra un aviso indicando si el texto de "confirmar contraseña"
 * coincide con la contraseña original, en cuanto el usuario empieza a escribir laconfirmación.
 *
 * @param password - Contraseña original.
 * @param confirmarPassword - Texto escrito en el campo de confirmación.
 * @returns El aviso de coincidencia, o null si aún no se ha escrito la confirmación.
 */
export const CoincidenciaPassword = ({ password, confirmarPassword }) => {
    const { t } = useTranslation();

    if (!confirmarPassword) return null;

    const coinciden = password === confirmarPassword;

    return (
        <div className={estilos.textoCoincidencia} style={{ color: coinciden ? '#2e9e44' : '#ff4d4f' }}>
            {coinciden
                ? t('registro.contraseñasCoinciden', '✓ Las contraseñas coinciden')
                : t('registro.contraseñasNoCoinciden', '✗ Las contraseñas no coinciden')}
        </div>
    );
};
