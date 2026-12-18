# Car Wash — app interna

Reemplaza el cuaderno del car wash. Se usa en una tablet horizontal del local para registrar lavados,
moverlos por el tablero, cobrar y hacer el cierre del día. Es solo para uso interno: no tiene agenda,
clientes ni parte pública. Todo en español de Guatemala y en quetzales (Q).

**Pantallas:** entrada con nombre + PIN · tablero del día (En espera, Lavando, Listo, Entregado) ·
nuevo lavado en un paso · cobro con vuelto · cierre del día · historial · ajustes (solo dueño).

**Tecnología:** React 19 + Vite + TypeScript + Tailwind 4 + TanStack Query + React Router ·
Hono en Cloudflare Workers (el mismo Worker sirve la app y `/api/*`) · Cloudflare D1 con Drizzle ORM ·
PWA para ponerla en la pantalla de inicio · respaldo diario a Google Sheets.

Detalles de diseño y seguridad: [docs/arquitectura.md](docs/arquitectura.md).

---

## 1. Correrla en local

Necesitas **Node.js 20.11 o más nuevo** (recomendado 22).

```bash
npm install

# 1) Secretos locales: copia el ejemplo y pon un SESSION_SECRET propio
cp .dev.vars.example .dev.vars
#    Genera un secreto con:
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"

# 2) Crea las tablas y la semilla en la base D1 LOCAL (queda en .wrangler/)
npm run db:migrate:local

# 3) Crea la cuenta del dueño (pregunta nombre, correo, contraseña y PIN)
npm run crear-dueno

# 4) Levanta todo
npm run dev
```

- `npm run dev` levanta Vite en <http://localhost:5173> (con recarga en vivo) y `wrangler dev` en el puerto 8787 para la API.
  Abre **http://localhost:5173**.
- Para probar como quedará en producción (el Worker sirviendo la app ya compilada):
  `npm run build` y luego `npx wrangler dev` → <http://localhost:8787>.
- Para probarla en la tablet dentro de la misma red Wi-Fi: `npm run dev` y abre `http://IP-DE-TU-COMPU:5173` en la tablet.

La primera vez la app pide el correo y la contraseña del dueño para **autorizar esa tablet** (90 días).
Después, cada persona toca su nombre y pone su PIN. El dueño agrega a los colaboradores en **Ajustes → Colaboradores y PIN**.

> La semilla trae tipos de vehículo (carro, camioneta, pick-up, moto), servicios y **precios de ejemplo**.
> Cámbialos en **Ajustes → Precios** antes de usar la app de verdad.

### Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Vite + `wrangler dev` juntos |
| `npm run build` | Revisa tipos y compila la app a `dist/client` |
| `npm test` | Pruebas (Vitest) |
| `npm run db:generate` | Genera una migración nueva en `/drizzle` después de cambiar `src/db/schema.ts` |
| `npm run db:migrate:local` / `db:migrate:remote` | Aplica migraciones a la base local / remota |
| `npm run crear-dueno` | Crea o actualiza un dueño en la base local (`-- --remote` para la remota) |
| `npm run iconos` | Regenera los PNG de la PWA desde `public/iconos/icono.svg` (necesita Playwright) |

### Pruebas

`npm test` corre las pruebas de: cálculos de dinero y vuelto, cierre del día, permisos por rol
(validados en la API, no solo en la interfaz), bloqueo de PIN, cookies firmadas, JWT de Google y respaldo
(con un Google simulado). Las pruebas de la API usan una base D1 real en memoria (Miniflare); no tocan tu base local.

---

## 2. Crear la base D1 en Cloudflare y aplicar migraciones

```bash
npx wrangler login
npx wrangler d1 create car-wash
```

El comando muestra un `database_id`. Cópialo en `wrangler.jsonc`, en `d1_databases[0].database_id`
(reemplaza el `00000000-...`). Ese ID no es secreto, se puede subir al repo.

```bash
# Tablas + semilla de ejemplo en la base remota
npm run db:migrate:remote

# Cuenta del dueño en la base remota
npm run crear-dueno -- --remote
```

Si olvidas la contraseña del dueño, vuelve a correr `npm run crear-dueno -- --remote` con el mismo correo:
actualiza la contraseña y el PIN, y lo desbloquea.

---

## 3. Respaldo a Google Sheets (cuenta de servicio)

Todas las noches a las **11:00 p. m. (hora de Guatemala)** el Worker copia a una hoja de Google
los lavados (pestaña **Lavados**), sus servicios (**Detalle**) y los cierres (**Cierres**), y reescribe
el **Catálogo**. También hay un botón **Respaldar ahora** en Ajustes → Respaldo.

1. Entra a <https://console.cloud.google.com/> y crea un proyecto (por ejemplo `car-wash-respaldo`).
2. En **APIs y servicios → Biblioteca**, busca **Google Sheets API** y actívala.
3. En **IAM y administración → Cuentas de servicio**, crea una cuenta (por ejemplo `respaldo-car-wash`).
   No necesita ningún rol del proyecto.
4. Entra a la cuenta → pestaña **Claves** → **Agregar clave → Crear clave nueva → JSON**. Se descarga un archivo `.json`.
   **Guárdalo fuera de la carpeta del proyecto** y nunca lo subas a GitHub.
5. Crea una hoja nueva en Google Sheets (por ejemplo "Respaldo Car Wash").
   Toca **Compartir** y agrega el correo de la cuenta de servicio
   (`respaldo-car-wash@tu-proyecto.iam.gserviceaccount.com`, está en el JSON como `client_email`) con permiso de **Editor**.
6. El ID de la hoja es lo que va entre `/d/` y `/edit` en el enlace:
   `https://docs.google.com/spreadsheets/d/`**`ESTE-ES-EL-ID`**`/edit`.

Las pestañas se crean solas en el primer respaldo. La app solo pide el permiso
`https://www.googleapis.com/auth/spreadsheets`.

Para probar el respaldo en local, pon los tres valores de Google en `.dev.vars`
(la llave en una sola línea, con `\n`, tal como viene en el JSON) y usa **Respaldar ahora**.

---

## 4. Secretos en Cloudflare (`wrangler secret put`)

Los secretos **nunca** van en el código ni en `wrangler.jsonc`. En local van en `.dev.vars` (ignorado por git);
en Cloudflare se guardan así:

```bash
# Secreto para firmar las cookies (usa uno distinto al de local)
npx wrangler secret put SESSION_SECRET

# Correo de la cuenta de servicio (client_email del JSON)
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_EMAIL

# ID de la hoja
npx wrangler secret put SHEETS_RESPALDO_ID

# Llave privada: lo más fácil es sacarla directo del JSON descargado
node -e "process.stdout.write(require('C:/ruta/al/archivo.json').private_key)" | npx wrangler secret put GOOGLE_PRIVATE_KEY
```

Cada comando pide el valor (o lo recibe por la tubería, como el último). Para ver cuáles hay: `npx wrangler secret list`.

> Cambiar `SESSION_SECRET` cierra todas las sesiones y le quita la autorización a **todas** las tablets.
> Úsalo si se pierde una tablet y no puedes quitarle la autorización desde Ajustes.

---

## 5. Desplegar con Workers Builds (cada push a `main`)

1. Sube el repo a GitHub.
2. En el panel de Cloudflare: **Workers & Pages → Crear → Importar un repositorio** y escoge el repo.
3. Configuración de compilación:
   - **Nombre del Worker:** `car-wash` (debe coincidir con `name` en `wrangler.jsonc`).
   - **Comando de compilación:** `npm run build`
   - **Comando de despliegue:** `npx wrangler deploy`
   - **Rama de producción:** `main`
4. Guarda. Desde ahora, **cada push a `main` compila y despliega** solo. Los demás branches pueden generar
   versiones de vista previa si activas esa opción.
5. Los secretos del paso 4 se guardan una sola vez; los despliegues no los borran.

**Migraciones:** cuando cambies el esquema (`npm run db:generate`), aplica la migración a la base remota
**antes** de hacer push: `npm run db:migrate:remote`. Si prefieres que Workers Builds lo haga, cambia el comando
de despliegue a `npx wrangler d1 migrations apply car-wash --remote && npx wrangler deploy`
(el token de la compilación necesita permiso de edición de D1).

El Cron Trigger del respaldo (`0 5 * * *`, en UTC) se registra solo al desplegar.

### Instalar en la tablet

Abre la URL del Worker (`https://car-wash.TU-SUBDOMINIO.workers.dev`) en Chrome de la tablet →
menú ⋮ → **Agregar a la pantalla de inicio**. Se abre en pantalla completa como una app.

---

## Seguridad del repositorio (es público)

- `.dev.vars*`, `.env*`, `.wrangler/`, `node_modules/`, `dist/`, los JSON de la cuenta de servicio y cualquier
  `.sql` de exportación están en `.gitignore`. Las únicas `.sql` del repo son las migraciones de `/drizzle`.
- `.dev.vars.example` solo tiene valores falsos.
- Antes de cada commit, revisa con `git status` que no aparezca ningún archivo de secretos ni de respaldo.
