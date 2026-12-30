# Tienda web: Gatsby + Drupal + Stripe

Tienda de tecnología bilingüe (español / inglés).

| Parte | Tecnología | Para qué sirve |
|---|---|---|
| Frontend | Gatsby | Páginas, carrito, checkout, perfil |
| Contenido y usuarios | Drupal | Productos, páginas, usuarios |
| Pagos | Stripe | Cobros, tarjetas guardadas, Apple/Google Pay |

## Cómo funciona

1. En el build, Gatsby descarga productos, páginas,
   variantes y taxonomías, y crea una página por cada uno usando el alias de Drupal como ruta.
2. En el navegador, el login, el registro y el perfil hablan directamente con Drupal.
3. El pago lo hace Stripe, el servidor crea un 'PaymentIntent' según el importe
   del carrito, y el navegador lo confirma con las tarjetas de Stripe Elements. Después se envía el recibo
   por correo a través del webform 'recibo_compra' de Drupal.


## Estructura del proyecto

```
├── gatsby-config.js        Plugins y conexión con Drupal
├── gatsby-node.js          Crea las páginas de productos y páginas básicas desde Drupal
├── gatsby-browser.js / gatsby-ssr.js   Envuelven la app con src/root-wrapper.js
├── locales/{es,en}/translation.json    Textos traducidos
└── src
    ├── config.js           URL de Drupal, nid de la portada, idiomas
    ├── root-wrapper.js     Proveedores de contexto (sesión y carrito)
    ├── api/                rutas públicas /api/<nombre>
    │   ├── crear-sesion-pago.js   Crea el PaymentIntent
    │   ├── crear-cliente.js       Crea el cliente de Stripe de un invitado que se registra
    │   ├── listar-tarjetas.js     Lista las tarjetas guardadas
    │   └── borrar-tarjetas.js     Borra una o todas las tarjetas
    ├── server/stripe.js    Cliente de Stripe y validaciones compartidas (fuera de api/ a propósito)
    ├── context/            AuthContext (sesión de Drupal) y CarritoContext (carrito persistente)
    ├── utils/              drupal.js, password.js, productos.js, recibo.js, rutas.js
    ├── components/         Header, Layout, ProductCard, CamposCheckout, CampoPassword, ...
    ├── pages/              index, tienda, carrito, checkout, exito, login, registro, perfil, 404
    └── templates/          producto.js y pagina.js (páginas creadas desde Drupal)
```

(La guía de instalación completa, paso a paso, se adjunta en la raíz del proyecto.)