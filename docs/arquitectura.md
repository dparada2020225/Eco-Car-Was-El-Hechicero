# Arquitectura y decisiones

## Un solo Worker

`wrangler.jsonc` sirve `dist/client` como assets con `not_found_handling: "single-page-application"` y `run_worker_first: ["/api/*"]`. Todo lo que empieza con `/api` lo atiende Hono (`src/worker/app.ts`); lo demás es la SPA. En desarrollo, Vite (puerto 5173) manda `/api` a `wrangler dev` (puerto 8787).

## Datos

| Tabla | Notas |
|---|---|
| `usuarios` | `rol` = `dueno` \| `colaborador`. Solo el dueño tiene correo y contraseña. `pin_hash`, `intentos_fallidos`, `bloqueado_hasta`. |
| `tipos_vehiculo` | Carro, Camioneta, Pick-up, Moto… con `orden` y `activo`. |
| `servicios` | `tipo` = `principal` (se elige uno) o `extra` (se suman). |
| `precios` | Servicio × tipo de vehículo, en centavos. Sin fila = no aplica. `es_ejemplo` marca los de la semilla. |
| `lavados` | Placa normalizada (índice), estado, total, cobro (método, recibido, vuelto), `dia` (registro) y `dia_cobro` (cobro) en hora de Guatemala, anulación (motivo, quién, cuándo). |
| `lavado_items` | Copia nombre, tipo y precio del servicio al momento del lavado: cambiar precios no altera el historial. |
| `cierres` | Uno por día (`dia` único). Totales por método, efectivo contado, diferencia y JSON por lavador. Se puede rehacer. |
| `auditoria` | Quién hizo qué. |
| `respaldos` | Cada respaldo a Google Sheets: origen (cron/manual), inicio, fin, resultado y cuántas filas mandó. |

- Precios: el servidor los toma del catálogo al registrar el lavado; el total que mande la interfaz se ignora.
- El lavado y sus items se insertan en un `batch` de D1 (una transacción).
- `lavados.actualizado_en` se renueva en cada cambio; `respaldado_en` dice hasta cuándo está en Google Sheets. Lo que tenga `actualizado_en > respaldado_en` va en el siguiente respaldo.
- Cambios de estado llevan `de` y `a`: el `UPDATE … WHERE estado = de` evita que dos tablets muevan la misma tarjeta dos veces (409).

## Acceso

- Cookies firmadas con HMAC-SHA256 (`hono/cookie`, secreto `SESSION_SECRET`), `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS.
  - `hechicero_dispositivo`: `{ d: id aleatorio, u: dueño que autorizó, exp }`, 90 días.
  - `hechicero_sesion`: `{ u: usuario, d: dispositivo, exp }`, 12 horas. Solo vale junto con la cookie del mismo dispositivo.
- En cada petición se vuelve a leer el usuario de la base: si lo desactivan o le cambian el rol, aplica de inmediato.
- Contraseñas y PIN: PBKDF2-SHA256, 100,000 iteraciones (el máximo que permite WebCrypto en Workers), sal aleatoria de 16 bytes. Formato `pbkdf2$iteraciones$sal$hash`.
- Bloqueo: `src/shared/pin.ts` (función pura, probada). Se usa igual para el PIN y para la contraseña del dueño.
- Permisos: tabla única en `src/shared/permisos.ts`; la API la aplica con `requiere(permiso)` en cada ruta y la interfaz solo la usa para esconder botones.

## Respaldo

`src/worker/respaldo/google.ts` firma el JWT (RS256, WebCrypto, llave PKCS#8) y llama a la API REST de Sheets v4. `respaldo.ts` toma solo lo que cambió (`actualizado_en > respaldado_en`) y hace *upsert* por la primera columna (ID del lavado, ID del item, día del cierre): lee la columna A, actualiza las filas que ya existen y agrega las nuevas. Al terminar marca `respaldado_en` solo en lo que no cambió mientras se respaldaba, para no perder un cambio hecho a media corrida.

## Interfaz

- Botones de 48 px o más (`min-h-12`), la mayoría de 56–80 px; teclado numérico propio para PIN y montos, y teclado de placa con prefijos de Guatemala, para no abrir el teclado del sistema con las manos mojadas.
- TanStack Query: el tablero se refresca cada 15 s; mover una tarjeta se ve al instante (actualización optimista) y se corrige si la API dice que no.
- Si la API responde 401 (`sin_sesion` / `sin_dispositivo`), la app vuelve a consultar `/api/acceso/estado` y manda a la pantalla que corresponde.
- Service worker mínimo (`public/sw.js`): permite instalar la PWA y abrir la interfaz con mala señal. La API nunca se guarda en caché.

## De dónde salió esta versión

Al principio se hicieron dos versiones de la app en paralelo. Esta las une:

**De la versión de la carpeta `car-wash`:** la marca (nombre, colores en un solo lugar, PWA “El Hechicero”; luego se puso el logo oficial y sus colores azul y negro), el teclado de placa propio con prefijos de Guatemala y los teclados numéricos (no se abre el teclado del sistema), validación con zod, lavado + items en una sola transacción, precios “de ejemplo” marcados hasta que el dueño los confirma, correo y contraseña del dueño editables desde Ajustes, reporte por servicio, el respaldo con *upsert* (actualiza filas en vez de duplicarlas) y la mayoría de las pruebas.

**De la versión que estaba en el repo:** el dueño queda en turno al autorizar la tablet, deshacer un cobro (solo dueño), “Deshacer” al mover una tarjeta, aviso de lavados de días anteriores, “Cambiar usuario”, protección CSRF por origen, la semilla como migración (se aplica sola también en producción), la tabla `respaldos` y respaldar solo lo que cambió, `crear-dueno` que también recupera el acceso, el reporte por método de pago, las pruebas con Miniflare (D1 real) y las versiones nuevas de Hono 5, React Router 8 y TypeScript 7.
