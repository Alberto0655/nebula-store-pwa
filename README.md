# Nébula Store — PWA de comercio electrónico

Proyecto académico de tienda en línea desarrollado con HTML, CSS, JavaScript, Node.js, Express y MySQL. Incluye registro/inicio de sesión, geolocalización, consulta meteorológica, catálogo, pagos de prueba con PayPal, mapa OpenStreetMap y funcionamiento offline mediante Service Worker.

## 1. Requisitos

- Node.js 18 o superior y npm.
- MySQL 8 (o compatible) y MySQL Workbench.
- Cuenta gratuita de OpenWeather para obtener una API Key.
- Cuenta de desarrollador PayPal para crear credenciales Sandbox (Client ID y Secret).
- Navegador moderno (Chrome, Edge o Firefox). Para PWA, geolocalización y Service Worker en producción se requiere HTTPS; `localhost` se considera un contexto seguro para desarrollo.

## 2. Instalar la base de datos

1. Abre MySQL Workbench y conéctate a tu servidor local.
2. Abre `sql/schema.sql` y ejecútalo completo.
3. Se crea la base `tienda_pwa` con las tablas `users`, `products` y `orders`, y se insertan tres productos de ejemplo.

## 3. Configurar el backend

En la carpeta raíz ejecuta:

```bash
npm install
```

Copia `.env.example` como `.env` y configura:

- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`: conexión MySQL.
- `JWT_SECRET`: cadena larga y aleatoria para firmar sesiones.
- `OPENWEATHER_API_KEY`: API Key de OpenWeather.
- `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET`: credenciales de una aplicación REST de PayPal en modo Sandbox.
- `PAYPAL_BASE_URL`: conserva `https://api-m.sandbox.paypal.com` para pruebas.

En `public/js/config.js`, asigna el mismo **Client ID Sandbox** a `window.PAYPAL_CLIENT_ID`. El Client Secret solo debe permanecer en `.env` del servidor; nunca se publica en JavaScript.

## 4. Ejecutar

```bash
npm run dev
```

Abre `http://localhost:3000`. Para producción:

```bash
npm start
```

Comprueba el backend en `http://localhost:3000/api/health`; debe mostrar `status: ok` y `database: connected`.

## 5. Probar las funciones

1. **Registro:** pulsa “Crear cuenta”, captura nombre, correo y contraseña (mínimo 8 caracteres). La contraseña se almacena con hash bcrypt.
2. **Inicio de sesión:** utiliza el correo y contraseña registrados. La API devuelve un JWT que el frontend utiliza para rutas protegidas.
3. **Geolocalización y clima:** después de iniciar sesión, permite el acceso a la ubicación. También puedes pulsar “Detectar ubicación”. El servidor consulta OpenWeather y devuelve los datos sin exponer la API Key en el navegador.
4. **Productos:** revisa el catálogo de tres productos obtenidos desde MySQL.
5. **Pago:** inicia sesión, selecciona “Comprar” y utiliza una cuenta compradora de prueba de PayPal Sandbox. La API crea la orden y captura el pago; al confirmarse, registra la compra y descuenta una unidad de inventario.
6. **Acerca de:** revisa misión, visión, contacto y mapa incrustado de OpenStreetMap.
7. **Instalación:** en Chrome/Edge abre el menú del navegador y selecciona “Instalar Nébula Store” o “Instalar aplicación”. La interfaz también muestra el botón de instalación cuando el navegador dispara `beforeinstallprompt`.
8. **Offline:** abre la app al menos una vez con conexión, espera a que el Service Worker se instale y recarga. Después desconecta la red: el shell (HTML, CSS, JS, manifest e iconos) se sirve desde caché. Las operaciones que necesitan servidor, clima, catálogo actualizado y pagos requieren conexión.

## 6. Publicación HTTPS

Una opción sencilla es desplegar el servidor Express en Render y utilizar una base MySQL administrada externa. Configura las variables del `.env` como Environment Variables en el panel del hosting; no subas `.env` al repositorio. Usa la URL HTTPS que entrega el proveedor. Actualiza `FRONTEND_URL` con el dominio final si separas frontend y backend. Como el proyecto sirve frontend y API desde el mismo Express, se recomienda desplegarlo como un único servicio web.

Para la entrega académica, publica el repositorio en GitHub y despliega la carpeta raíz como servicio Node. Antes de compartir el enlace, verifica `/api/health`, registro, login, catálogo, clima y la instalación PWA en el dominio HTTPS.

## 7. Estructura

```text
tienda-pwa/
├── public/
│   ├── css/styles.css
│   ├── js/app.js
│   ├── js/config.js
│   ├── icons/
│   ├── index.html
│   ├── manifest.webmanifest
│   └── service-worker.js
├── src/
│   ├── config/db.js
│   ├── middleware/auth.js
│   ├── routes/auth.js
│   ├── routes/products.js
│   ├── routes/payments.js
│   └── server.js
├── sql/schema.sql
├── .env.example
├── .gitignore
└── package.json
```

## 8. Consideraciones de seguridad y alcance

- PayPal está configurado para **Sandbox**: no procesa dinero real. Para producción se requieren credenciales Live y una revisión adicional de seguridad y cumplimiento.
- La ubicación se solicita mediante el permiso del navegador; el usuario puede rechazarlo.
- El modo offline conserva la interfaz, no convierte los pagos ni las operaciones de base de datos en funciones offline.
- No se debe guardar información de tarjetas en esta aplicación. El pago se realiza en el flujo de PayPal.
- Antes de producción, añade validación más estricta, políticas de privacidad, HTTPS, gestión de secretos y pruebas de integración.

## 9. Endpoints principales

| Método | Ruta | Función |
|---|---|---|
| POST | `/api/auth/register` | Registrar usuario |
| POST | `/api/auth/login` | Iniciar sesión |
| GET | `/api/products` | Consultar catálogo |
| GET | `/api/weather?lat=...&lon=...` | Consultar clima |
| POST | `/api/payments/create-order` | Crear orden PayPal (JWT) |
| POST | `/api/payments/capture-order` | Capturar y registrar pago (JWT) |
| GET | `/api/health` | Estado del servidor y MySQL |
