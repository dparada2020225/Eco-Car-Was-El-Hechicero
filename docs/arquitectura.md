# Arquitectura y decisiones

## Un solo Worker
`src/worker/index.ts` exporta `fetch` (API en `/api/*`) y `scheduled` (respaldo nocturno).
Los archivos de la interfaz (`dist/client`) los sirve el mismo Worker con *Workers Static Assets*;
cualquier ruta que no sea `/api/*` ni un archivo devuelve `index.html` (SPA).

| Carpeta | Qué hay |
|---|---|
| `src/client` | React (pantallas en `paginas/`, piezas en `componentes/`) |
| `src/worker` | API con Hono, sesiones, respaldo a Google Sheets |
| `src/db` | Esquema de Drizzle (las migraciones salen a `/drizzle`) |
| `src/shared` | Código que usan los dos lados: dinero, fechas, placas, permisos, cierre |
| `scripts` | Crear el primer dueño, generar íconos |
| `tests` | Vitest; las pruebas de API corren contra D1 real (Miniflare en memoria) |

## Dinero y fechas
- Todo el dinero está en **centavos enteros** (`2550` = Q 25.50). Nunca se usan decimales para sumar.
- Los precios los calcula **el servidor** desde el catálogo; la tablet solo manda qué servicios se escogieron.
  Cada `lavado_items` guarda una copia del nombre y el precio, así que cambiar precios no altera lavados pasados.
- Las fechas se guardan en UTC (ISO). El **día de negocio** se calcula en `America/Guatemala`:
  - `dia_negocio`: día en que se registró el lavado.
  - `dia_cobro`: día en que se cobró. **El cierre cuenta por día de cobro**, que es cuando entra el dinero.

## Acceso
1. **Tablet autorizada**: el dueño entra con correo y contraseña (PBKDF2-SHA256, 100 000 iteraciones,
   el máximo que acepta WebCrypto en Workers). Se guarda la cookie firmada `cw_disp` por 90 días.
2. **Turno**: en una tablet autorizada, cada persona toca su nombre y pone su PIN (4 a 6 dígitos, también con PBKDF2).
   La cookie `cw_ses` dura 12 horas y va ligada a la tablet.
3. Las cookies son `HttpOnly`, `SameSite=Strict` y `Secure` en HTTPS, firmadas con HMAC-SHA256 usando `SESSION_SECRET`.
4. En cada petición se vuelve a leer el usuario de la base: si lo desactivan o le cambian el rol, aplica de inmediato.
5. 5 intentos fallidos (PIN o contraseña) bloquean al usuario 5 minutos. El dueño puede desbloquearlo en Ajustes.
6. Los permisos por rol están en `src/shared/permisos.ts` y **cada ruta de la API los valida** con `requiere(...)`.
7. Las peticiones que cambian datos se rechazan si el encabezado `Origin` es de otro sitio.

Para quitarle la autorización a **todas** las tablets a la vez, cambia `SESSION_SECRET`.

## Lavados
- Estados: `en_espera → lavando → listo → entregado`. Solo se mueve un paso a la vez.
- Pasar a `entregado` exige el cobro (método de pago; en efectivo, con cuánto pagó y se calcula el vuelto).
- Regresar un lavado ya cobrado solo lo puede hacer el dueño (se borra el cobro y queda en auditoría).
- Los lavados **no se borran**: el dueño los anula con un motivo. Todo cambio queda en la tabla `auditoria`.

## Respaldo a Google Sheets
Cada noche (cron `0 5 * * *` = 11:00 p. m. en Guatemala) o con "Respaldar ahora":
- Se pide un token a Google firmando un JWT RS256 con WebCrypto (scope solo `spreadsheets`).
- **Lavados** y **Detalle**: se agregan los lavados terminados (entregados o anulados) o de días anteriores
  que aún no se habían respaldado. Los que siguen en proceso esperan al siguiente respaldo.
- **Cierres**: se agregan los cierres nuevos o rehechos.
- **Catálogo**: se reescribe completo.
- La primera columna (`Clave`) evita filas duplicadas aunque el respaldo corra dos veces.
  Si se anula un lavado que ya estaba respaldado, se agrega otra fila con clave `<id>-A`.
- El resultado de cada intento queda en la tabla `respaldos` y se ve en Ajustes → Respaldo.
