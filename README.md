# Eco Car Wash El Hechicero

App web interna para reemplazar el cuaderno del car wash. La usan el dueño y sus colaboradores en una tablet horizontal del local: registrar lavados, moverlos por el tablero (En espera → Lavando → Listo → Entregado), cobrar con vuelto, hacer el cierre del día y respaldar todo en Google Sheets.

Todo va por **módulos** que el súper admin prende o apaga desde su panel (sección 10). La página pública del negocio es un sitio aparte (sección 11): desde ahí no hay ninguna forma de llegar a la app.

- **Interfaz:** React 19 + Vite + TypeScript + Tailwind 4 + TanStack Query + React Router
- **Servidor:** Hono en Cloudflare Workers (el mismo Worker sirve la interfaz y `/api/*`)
- **Base de datos:** Cloudflare D1 con Drizzle ORM (migraciones en `/drizzle`)
- **PWA:** se instala en la pantalla de inicio y abre en pantalla completa
- **Respaldo:** Google Sheets con una cuenta de servicio (cron diario a las 11:00 p.m. de Guatemala)

```
src/client   interfaz (pantallas, componentes, estilos)
src/worker   API Hono, acceso/roles, módulos, respaldo a Google Sheets, cron
src/publico  Worker aparte de la página pública (HTML del servidor, solo lee la base)
publico-estatico  logo, íconos y letra de la página pública
src/db       esquema de Drizzle
src/shared   reglas compartidas: dinero, fechas, placa, permisos, PIN, cierre
scripts      crear dueño, generar íconos
drizzle      migraciones SQL (incluye la semilla de ejemplo)
tests        pruebas con Vitest
docs         notas de diseño
```

---

## 1. Correrla en local

Necesitas **Node 20.11 o más reciente** (recomendado Node 22 o 24).

```bash
npm install

# 1. Secretos locales (no se suben al repo)
cp .dev.vars.example .dev.vars
#    Abre .dev.vars y pon un SESSION_SECRET largo. Para generarlo:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
#    Los de Google se pueden dejar con los valores falsos mientras no pruebes el respaldo.

# 2. Base D1 local (queda en .wrangler/, también ignorada por git).
#    Crea las tablas y carga el catálogo DE EJEMPLO (tipos de vehículo, servicios y precios).
npm run db:migrar:local

# 3. Primer dueño (pide nombre, correo, contraseña y PIN)
npm run crear-dueno

# 4. A trabajar
npm run dev
```

`npm run dev` levanta dos cosas a la vez:

- `wrangler dev` en http://localhost:8787 (API + D1 local)
- Vite en http://localhost:5173 con recarga en caliente; manda `/api` al Worker

Abre **http://localhost:5173**. La primera vez te pide autorizar la tablet con el correo y la contraseña del dueño, y el dueño queda en turno de una vez. Cuando alguien toca **Cambiar usuario**, sale la pantalla de nombres + PIN.

Para probarla en la tablet real dentro de tu red: Vite escucha en todas las interfaces, así que abre `http://IP-DE-TU-COMPU:5173` desde la tablet.

Otros comandos:

| Comando | Qué hace |
|---|---|
| `npm run build` | Revisa tipos y genera la interfaz en `dist/client` |
| `npm test` | Corre las pruebas (Vitest) |
| `npm run preview` | Compila y corre todo como en producción con `wrangler dev` (http://localhost:8787) |
| `npm run db:generar` | Genera una migración nueva en `/drizzle` después de cambiar `src/db/schema.ts` |
| `npm run iconos` | Vuelve a generar los íconos PNG de la PWA desde `public/logo.svg` |

> Para probar el respaldo nocturno en local: `npx wrangler dev --test-scheduled` y luego abre
> `http://localhost:8787/cdn-cgi/handler/scheduled?cron=0+5+*+*+*`.

---

## Demo en GitHub Pages (sin servidor)

Para ver la app desde cualquier teléfono sin desplegar nada:
**https://dparada2020225.github.io/Eco-Car-Was-El-Hechicero/**

Es la misma app y la misma API, pero corriendo **dentro del navegador** con una base SQLite (sql.js) que se guarda solo en ese teléfono. Trae lavados de ejemplo y un botón “DEMO · ver accesos” con los datos para entrar y para reiniciarla. No toca la base real ni manda nada a ningún lado (el respaldo a Google no funciona ahí).

```bash
npm run build:demo   # genera dist/demo (con 404.html para las rutas)
```

Para publicarla, sube el contenido de `dist/demo` a la rama `gh-pages` (GitHub → Settings → Pages → Deploy from a branch → `gh-pages`). La app real (Workers) no incluye nada del código de la demo: `__DEMO__` es `false` al compilar y se elimina.

---

## 2. Cómo funciona el acceso

1. **El dueño autoriza la tablet** con su cuenta de Google (o con correo y contraseña mientras Google no esté configurado) y queda en turno. Queda una cookie firmada de dispositivo por **90 días**. Sin esa cookie no aparece la pantalla de PIN ni responde la API.
2. **Cada persona toca su nombre y pone su PIN** (4 a 6 dígitos, guardado con hash PBKDF2). La sesión dura **un turno: 12 horas**.
3. **5 PIN incorrectos bloquean a esa persona 5 minutos** (15 y 60 si se repite el mismo día). Cada intento se aparta antes de revisarlo, así que mandar muchos a la vez no se salta el bloqueo. El dueño la puede desbloquear antes en Ajustes → Colaboradores y PIN.
4. **Roles** (validados en la API, no solo en la interfaz):
   - **Colaborador:** solo ve el **Tablero** y las **Citas**. Registra lavados (ve de quién es la placa), los mueve, recibe anticipos, cobra y entrega. No ve el dinero del día (en su tablero sale cuántos vehículos van), ni el historial, clientes, inventario, cierre, reportes ni ajustes; solo puede abrir los lavados que están en el tablero de hoy.
   - **Dueño:** todo lo anterior y además edita catálogo, precios y personas, anula lavados, da cortesías, hace el cierre, ve reportes y respalda.

Los lavados **nunca se borran**: el dueño los anula con un motivo y queda quién y cuándo. Si se cobró por error, el dueño puede **deshacer el cobro** (regresa a “Listo”). Todo cambio importante queda en la tabla `auditoria`.

Para no depender de la buena puntería con las manos mojadas: al mover una tarjeta aparece **Deshacer** por unos segundos, y desde el detalle (⋯) se puede regresar un paso.

**¿Se perdió o robaron una tablet?** El dueño que la autorizó toca Ajustes → Esta tablet → **Cerrar las demás tablets**: se cierran al momento todas las suyas, menos la que está usando. Cambiar su contraseña o su correo hace lo mismo. Cambiar un PIN cierra las demás sesiones de esa persona. Para cerrar absolutamente todo, cambia `SESSION_SECRET` (también apaga los dos pasos: hay que borrar `segundo_factor` y activarlos de nuevo).

**Entrar con Google:** la primera vez se reconoce al dueño por su correo y su cuenta queda ligada: después solo entra esa misma cuenta. Al entrar con Google se borran su contraseña y sus dos pasos de la base, porque de eso ya se encarga Google. **Antes de poner los secretos, revisa que el correo de cada dueño sea de verdad suyo:** quien tenga la cuenta de Google de ese correo entra como dueño. Si algún día falla Google, `npm run crear-dueno -- --remoto` con el mismo correo le pone contraseña otra vez.

**Dos pasos (solo con contraseña):** cada dueño los activa en Ajustes → Esta tablet. El código se pide al autorizar una tablet, no con el PIN. Si perdió el teléfono y los códigos de respaldo: `npx wrangler d1 execute car-wash --remote --command "DELETE FROM segundo_factor WHERE usuario_id = 1"`.

**Contraseñas:** PBKDF2-SHA256 con 100,000 vueltas, el máximo de Cloudflare Workers. OWASP pide más (o Argon2id), pero no cabe en los 10 ms de CPU del plan gratis. Al pasar al plan de pago conviene cambiarlo.

---

## 3. Crear la base D1 en Cloudflare y aplicar migraciones

```bash
npx wrangler login
npx wrangler d1 create car-wash
```

Copia el `database_id` que te devuelve y ponlo en `wrangler.jsonc` (reemplaza el de ceros). Ese ID **no es secreto**, se puede subir al repo.

```bash
npm run db:migrar:remoto        # crea las tablas y el catálogo de ejemplo
npm run crear-dueno -- --remoto # primer dueño en la base de Cloudflare
```

Cuando cambies el esquema (`src/db/schema.ts`): `npm run db:generar`, revisa el SQL nuevo en `/drizzle`, pruébalo con `npm run db:migrar:local` y luego **aplícalo en Cloudflare a mano con `npm run db:migrar:remoto` antes de hacer push**. El despliegue automático (sección 6) solo publica el código: no toca la base.

**¿El dueño olvidó su contraseña?** Corre otra vez `npm run crear-dueno` (con `-- --remoto` para producción) con el mismo correo: le pone la contraseña y el PIN nuevos y lo desbloquea.

**Cuenta protegida:** una cuenta marcada como protegida solo la puede cambiar esa misma persona (nombre, rol, correo, contraseña, PIN, activa). Los demás dueños la ven con un candado y sin botón **Editar**, y la API les responde 403. Sirve para que el desarrollador no pierda el acceso mientras el negocio prueba la app. Se pone o se quita desde la consola de D1 (no desde la app):

```sql
UPDATE usuarios SET protegido = 1 WHERE correo = 'correo@del-dueno.com';  -- proteger
UPDATE usuarios SET protegido = 0 WHERE correo = 'correo@del-dueno.com';  -- quitar la protección
```

**Precios de ejemplo:** la semilla (migración `drizzle/0001_semilla.sql`) los marca como “ejemplo”. En Ajustes → Catálogo y precios salen en amarillo hasta que el dueño los edite o toque “Ya están bien”.

---

## 4. Secretos

| Secreto | Para qué |
|---|---|
| `SESSION_SECRET` | Firmar las cookies de tablet y de turno (mínimo 32 caracteres, aleatorio) |
| `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` | Entrar con Google (opcionales; ver abajo) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Correo de la cuenta de servicio de Google |
| `GOOGLE_PRIVATE_KEY` | Llave privada de esa cuenta de servicio |
| `SHEETS_RESPALDO_ID` | ID de la hoja de respaldo |

**En local** van en `.dev.vars` (ignorado por git). **En Cloudflare**, uno por uno:

```bash
npx wrangler secret put SESSION_SECRET
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_EMAIL
npx wrangler secret put GOOGLE_PRIVATE_KEY
npx wrangler secret put SHEETS_RESPALDO_ID
```

Cada comando te pide el valor (pégalo y Enter). Para la llave privada pega el valor de `private_key` del JSON **tal cual, con los `\n`**; la app los convierte en saltos de línea.

Nunca pongas secretos en `wrangler.jsonc`, en el código ni en el README.

### Activar «Entrar con Google»

1. Aplica las migraciones: `npm run db:migrar:remoto`.
2. En https://console.cloud.google.com → **Google Auth Platform**: tipo **Externo**, nombre de la app y tu correo. Permisos: solo `openid`, `email` y `profile`. Publícala («En producción»); con esos permisos Google no pide verificación.
3. **Clientes → Crear cliente → Aplicación web.** En **URI de redireccionamiento autorizados** pon la dirección de la app seguida de `/api/acceso/google/vuelta`, por ejemplo `https://car-wash.TU-CUENTA.workers.dev/api/acceso/google/vuelta`. Para probar en local agrega `http://localhost:8787/api/acceso/google/vuelta`.
4. Guarda los dos valores: `npx wrangler secret put GOOGLE_CLIENT_ID` y `npx wrangler secret put GOOGLE_CLIENT_SECRET`.

El botón aparece solo cuando los dos secretos existen.

---

## 5. Respaldo en Google Sheets

El Worker firma un JWT RS256 con WebCrypto (sin librerías de Node), lo cambia por un token en `https://oauth2.googleapis.com/token` y usa **solo** el scope `https://www.googleapis.com/auth/spreadsheets`.

### Crear la cuenta de servicio

1. Entra a https://console.cloud.google.com y crea un proyecto (por ejemplo `car-wash-respaldo`).
2. **APIs y servicios → Biblioteca →** busca **Google Sheets API** → **Habilitar**.
3. **APIs y servicios → Credenciales → Crear credenciales → Cuenta de servicio.** Ponle un nombre (`respaldo-car-wash`), no le des roles y termina.
4. Abre la cuenta de servicio → pestaña **Claves → Agregar clave → Crear clave nueva → JSON.** Se descarga un archivo.
   - De ese archivo solo necesitas `client_email` → `GOOGLE_SERVICE_ACCOUNT_EMAIL` y `private_key` → `GOOGLE_PRIVATE_KEY`.
   - **No guardes ese JSON dentro del proyecto** (el `.gitignore` ya bloquea `*service-account*.json` y `credenciales*.json`, pero mejor bórralo después de copiar los valores).

### Crear y compartir la hoja

1. Crea una hoja nueva en Google Sheets (en la cuenta de Google que va a guardar el respaldo).
2. Copia su ID: es lo que va entre `/d/` y `/edit` en el enlace → `SHEETS_RESPALDO_ID`.
3. **Compartir →** pega el `client_email` de la cuenta de servicio → rol **Editor** → quita “Notificar” → Compartir.

No hace falta crear pestañas: el primer respaldo crea **Lavados**, **Detalle**, **Cierres** y **Catálogo** con sus encabezados. Las de los módulos (**Inventario**, **Movimientos inventario**, **Clientes**, **Citas**) se crean solas la primera vez que tienen algo que guardar.

### Qué hace cada respaldo

- Corre solo cada noche con el Cron Trigger `0 5 * * *` (05:00 UTC = **11:00 p.m. en Guatemala**), o cuando el dueño toca **Ajustes → Respaldo → Respaldar ahora**.
- Manda **solo lo que cambió** desde el último respaldo: lavados nuevos, movidos, cobrados, anulados o con el cobro deshecho, su detalle, y cierres nuevos o rehechos (aunque sean de días anteriores).
- Usa el ID como llave: si la fila ya está en la hoja la **actualiza**; si no, la agrega. Respaldar dos veces no duplica nada.
- **Catálogo** se reescribe completo cada vez.
- Cada respaldo queda en la tabla `respaldos` (fecha, resultado y cuántas filas). En Ajustes → Respaldo se ve el último y cuántos lavados esperan el siguiente.

### Si se pierden o se dañan datos

1. **Primero, Time Travel de D1** (incluido, sin configurar nada): regresa la base a cualquier minuto de los últimos **7 días** en el plan gratis (30 en el de pago).
   ```bash
   npx wrangler d1 time-travel info car-wash --timestamp="2026-12-20T15:00:00-06:00"
   npx wrangler d1 time-travel restore car-wash --timestamp="2026-12-20T15:00:00-06:00"
   ```
   La restauración devuelve un *bookmark* para deshacerla si te equivocaste de hora.
2. **Si pasó más tiempo o se borró la cuenta de Cloudflare:** la hoja de Google tiene todos los lavados, su detalle, los cierres y el catálogo, con sus IDs. Sirve para consultar a mano y para volver a cargar los datos en una base nueva.

---

## 6. Desplegar con Workers Builds (cada push a `main`)

1. Sube el repo a GitHub (sin `.dev.vars`; el `.gitignore` ya lo cuida).
2. Crea la base D1 remota y pon su `database_id` en `wrangler.jsonc` (sección 3).
3. En https://dash.cloudflare.com → **Workers & Pages → Create → Import a repository** → elige el repo.
4. Configura:
   - **Project name:** `car-wash` (debe ser igual a `name` en `wrangler.jsonc`)
   - **Production branch:** `main`
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
   - **Variables de build:** `NODE_VERSION` = `22`
5. Pon los secretos con `wrangler secret put` (sección 4) o en **Settings → Variables and Secrets** del Worker (tipo *Secret*).
6. Haz push a `main`: Cloudflare compila y publica. El cron queda registrado solo (viene en `wrangler.jsonc`).

**Las migraciones van aparte, a mano:** el token que Cloudflare crea por defecto para Workers Builds no tiene permiso sobre D1, así que el despliegue automático no toca la base. Si cambias el esquema, corre `npm run db:migrar:remoto` desde tu compu **antes** del push (las migraciones solo agregan; el código viejo sigue funcionando con las tablas nuevas).

> ¿Prefieres que el despliegue también migre? Crea un token en **My Profile → API Tokens → Create Custom Token** con *Account · Workers Scripts · Edit*, *Account · D1 · Edit*, *Account · Account Settings · Read*, *User · User Details · Read* y *User · Memberships · Read*, selecciónalo en **Settings → Build → API token** del Worker y cambia el deploy command a `npx wrangler d1 migrations apply car-wash --remote && npx wrangler deploy`.

Después del primer despliegue: abre la URL `*.workers.dev` en la tablet, autoriza con el dueño y agrégala a la pantalla de inicio (Chrome → menú ⋮ → **Agregar a la pantalla principal** / **Instalar app**).

> Si después pasan todo a cuentas de tu amigo (Google y Cloudflare), repite las secciones 3 a 6 con sus cuentas y exporta/importa los datos de D1 con `wrangler d1 export`. Los archivos `.sql` exportados están en el `.gitignore` a propósito: tienen datos reales.

---

## 7. Cambiar el logo, los íconos y los colores

**Logo:** `public/logo.svg` es el logo oficial de Eco Carwash El Hechicero (el escudo con el hechicero), vectorizado a partir de la imagen de su página: negro `#0a0a0a` y azul `#3d7095`, fondo transparente. Para cambiarlo, reemplaza ese archivo (de preferencia un SVG cuadrado). Se usa en el encabezado, en las pantallas de entrada y como ícono de la pestaña.

**Íconos de la PWA:** después de cambiar el logo corre

```bash
npm run iconos
```

Genera en `public/iconos/` los PNG de 192 y 512 px, la versión *maskable* (con más margen, para Android) y el `apple-touch-icon`. El color de fondo de los íconos se cambia en `scripts/generar-iconos.mjs` (`FONDO`). Si tienes los PNG del diseñador, ponlos directamente con esos mismos nombres. Las tablets que ya tenían la app instalada pueden tardar en mostrar el ícono nuevo; si no cambia, quítala de la pantalla de inicio y vuélvela a agregar.

**Colores:** están en **un solo lugar**, el bloque `@theme` de `src/client/estilos.css`:

- `--color-primario-50 … 950` → azul del sombrero del logo (`primario-600` = `#3d7095`): botones principales y seleccionados
- `--color-secundario-50 … 950` → negro/carbón del escudo: encabezado, totales y acentos
- `--color-listo-*` → verde de estado para la columna “Listo” y “cuadra exacto” (no es color de marca)

Cambia esas escalas (puedes generarlas en https://uicolors.app a partir del color oficial) y toda la app se actualiza. Ajusta también `theme_color`/`background_color` en `public/manifest.webmanifest` y `<meta name="theme-color">` en `index.html`, que son el color de la barra del sistema.

**Nombre:** “Eco Car Wash El Hechicero” en `index.html` y `manifest.webmanifest` (`name`); nombre corto “El Hechicero” en `short_name`.

---

## 8. Pruebas

```bash
npm test
```

- **Dinero:** conversión a centavos, totales, vuelto y sugerencias de billetes.
- **Cierre del día:** totales por método de pago y por lavador, anulados y pendientes fuera, diferencia del efectivo; y el flujo completo por la API (registrar → avanzar → cobrar con vuelto → cerrar).
- **Permisos por rol:** la tabla de permisos y cada ruta de dueño respondiendo 403 a un colaborador; sin tablet autorizada, 401; cookie alterada, 401.
- **Bloqueo de PIN:** 5 intentos → 5 minutos, desbloqueo por el dueño, duración de cookies (90 días / 12 h).
- **Respaldo:** JWT RS256 válido y respaldo contra una hoja falsa: no duplica filas, solo manda cambios y actualiza un lavado que se cobró después.

Las pruebas de la API corren las rutas reales con las migraciones de `/drizzle` sobre una **D1 real en memoria con Miniflare** (el mismo motor de `wrangler dev`), ver `tests/ayudas.ts`. También se prueba que el dueño pueda deshacer un cobro y que se rechacen peticiones de otra página (CSRF).

---

## 9. Notas

- Dinero siempre en **centavos enteros**; fechas en **UTC**; el “día” del negocio se calcula en **America/Guatemala**. Un lavado cuenta en el cierre del día en que **se cobró**.
- La placa se guarda normalizada (mayúsculas, sin guiones ni espacios) y tiene índice; al escribirla, si ya vino antes, se carga su último servicio.
- El tablero se refresca cada 15 segundos y dos tablets no pueden mover la misma tarjeta dos veces (la API rechaza el segundo toque).
- Trabajos de varios días (detallados): al registrar se elige **¿Para cuándo?** (hoy, mañana, pasado mañana u otra fecha, hasta 60 días) y se puede cambiar desde el detalle. El tablero muestra todo lo pendiente de cualquier día, ordenado por fecha de entrega: "Entrega el Lun 21 dic" en azul, "Se entrega hoy" en ámbar y "Atrasado" en rojo. La fecha también va al respaldo (columna *Entrega prometida*).
- Más detalle de las decisiones en [`docs/arquitectura.md`](docs/arquitectura.md).
- Esta versión une las dos que se hicieron al inicio (la de la carpeta `car-wash` y la que estaba en este repo); qué se tomó de cada una está en `docs/arquitectura.md`.

---

## 10. Módulos y panel de súper admin

Cada parte de la app es un módulo. **Ajustes no lo es**: siempre está. Solo el súper admin entra a **Más → Súper admin** y prende o apaga módulos; nadie más ve esa pantalla.

| Módulo | Qué hace | Necesita |
|---|---|---|
| Cobros | Cobrar al entregar: método, vuelto. Apagado, «Listo» se entrega sin cobrar | |
| Historial | Buscar lavados anteriores | |
| Cierre de caja | Cuadre del efectivo y reporte de 14 días | Cobros |
| Respaldo | Copia a Google Sheets (cron y manual) | |
| Clientes | Ficha del cliente con sus placas e historial | |
| Aviso por WhatsApp | Botón «Avisar» en los carros listos con el mensaje ya escrito | |
| Cobros avanzados | Anticipos y cortesías (la cortesía solo el dueño, con motivo) | Cobros |
| Citas | Agenda para detallados; «Llegó» abre el lavado ya lleno | |
| Inventario | Productos y herramientas: entradas, usos, conteos y aviso de «se está acabando» | |
| Estadísticas | Ingresos, horas y días con más trabajo, lo más vendido | Cobros |
| Página pública | Prende el sitio público (sección 11) | |

- Los módulos nuevos empiezan **apagados**. Apagar uno esconde sus pantallas y la API responde 403, pero **no se borra nada**.
- El cierre cuenta todo el dinero del día aunque un módulo esté apagado: cobros (lo que faltaba después del anticipo; una cortesía no suma) y anticipos recibidos ese día. **Efectivo esperado = efectivo que entró ese día.**
- Para que alguien sea súper admin se cambia directo en la base (a propósito no hay botón):
  ```sql
  UPDATE usuarios SET superadmin = 1 WHERE id = 1;
  ```

---

## 11. Página pública (Worker aparte)

La app sigue en su link de siempre, con `noindex` en todo (`<meta>`, `public/_headers` y la API). Lo que Google indexa es **otro Worker**, `eco-car-wash-el-hechicero` (`wrangler.publico.jsonc`, código en `src/publico`):

- HTML hecho en el servidor; el único JavaScript es el globo de Visítanos (`tierra.bin` trae los puntos), **sin ningún enlace a la app** (hay una prueba que lo revisa).
- Lee la misma base D1, solo lectura: nombre, descripción, horario, dirección, mapa, WhatsApp y redes (se editan en **Ajustes → Negocio y página**).
- Precios solo si se prende **Mostrar precios** en ese mismo lugar (apagado de fábrica porque los precios del catálogo son de ejemplo). Se muestra «Desde Q…».
- Con el módulo Citas prendido el botón dice «Reservar por WhatsApp».
- Con el módulo **Página pública** apagado muestra «Muy pronto» con `noindex`.
- Tiene `robots.txt`, `sitemap.xml` y datos estructurados de negocio local (`AutoWash`). La página se arma en cada visita (pocas lecturas a la base), así que prender o apagar el módulo o cambiar un ajuste tarda como mucho 30 segundos en verse (se guarda una copia en memoria para no gastar la cuota de la base).

Diseño: en la portada, el hechicero del logo (`publico-estatico/hechicero.svg`) sale de la espuma, que es su barba; el título dice qué hacen y dónde (si la dirección dice Ciudad Vieja, la menciona). En el teléfono, «Reservar» y «Llegar» quedan fijos abajo. La animación del detallado son cuatro videos hechos en 3D (sedán, pickup, moto y deportivo, en `publico-estatico/detallado/`; se generan con `scripts/detallado-3d.py`). Los modelos son CC BY 4.0 y su crédito va al pie del video: no se quita. Las tarjetas de «Lo que hacemos» y la galería usan fotos de su TikTok (`publico-estatico/fotos/`); para cambiarlas se reemplazan esos archivos o se edita `ESPECIALIDADES` / `GALERIA` en `src/publico/pagina.ts`.

Probarla en local: `npm run dev:publico` (http://localhost:8788).

Publicarla con Workers Builds, igual que la app pero como **otro** Worker del mismo repo:

- **Project name:** `eco-car-wash-el-hechicero`
- **Build command:** *(vacío)*
- **Deploy command:** `npx wrangler deploy -c wrangler.publico.jsonc`
- **Build watch paths** (opcional): `src/publico/*`, `src/shared/*`, `publico-estatico/*`, `wrangler.publico.jsonc`

O a mano: `npm run deploy:publico`. Queda en `https://eco-car-wash-el-hechicero.<tu-subdominio>.workers.dev`; con un dominio propio se conecta en **Settings → Domains & Routes** del Worker.
