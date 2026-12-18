# Matrix

Centro de control personal de Julio: proyectos, infraestructura, finanzas, correo e IA en un solo sistema.
La parte funcional se construye aquí; el diseño final se hará con los componentes de **Arc** ([uiarc.dev](https://uiarc.dev)).

## Estado: Fase 3 — IA, desarrollo, finanzas y reservas

| Módulo | Qué hace |
| --- | --- |
| IA 360 | Chat con **Claude, ChatGPT (Codex) y Gemini usando tus suscripciones** (no créditos de API): los CLIs oficiales corren en el servidor como un usuario sin privilegios y sin herramientas. Conversaciones, contexto de Matrix o de un proyecto, prompts guardados y uso |
| Desarrollo | API REST `/api/v1` con llaves `mx_` (resumen para Alexa/Home Assistant, proyectos, tareas, facturas, alertas, agenda), webhooks firmados con reintentos, webhook tester, librería de APIs e integraciones |
| Finanzas | Cobros de facturas + ingresos/gastos manuales, gráfico de 12 meses, gastos por categoría, metas automáticas, ayuda del IT-1 y TXT de los formatos 606 y 607 |
| Reservas | Tipos de cita con disponibilidad semanal, página pública `/r/<enlace>` que descuenta tus huecos ocupados de Google Calendar, cita con invitación, correo de confirmación y enlace para cancelar |
| Archivos | Pestaña de cada proyecto: carpetas, subida por arrastre, vista previa de imágenes, PDF, vídeo y código |
| Correo | Vista tipo Gmail: Principal, Promociones, Social, Notificaciones y Foros; carpetas con iconos y contadores, etiquetas, acciones en lote y paginación |
| Calendario | Los eventos ya no se salen de su día; al pulsarlos se ven y editan (también los de Google) sin salir de Matrix |

### Fase 2 — Operación diaria

| Módulo | Qué hace |
| --- | --- |
| Correo | Bandeja unificada de varias cuentas: Gmail (API) y correos de dominio (IMAP/SMTP: Hostinger, cPanel, CyberPanel…). Leer, buscar, responder, reenviar, adjuntos, archivar, papelera, destacados, firmas y cuenta predeterminada. El HTML se muestra aislado y las imágenes remotas se bloquean hasta que las permites |
| Calendario | Semana, mes y agenda con tu Google Calendar, eventos propios de Matrix, tareas con fecha, hitos y fechas de cobro |
| Infraestructura | Servidores (credencial en el Vault), terminal SSH en pestañas, dominios con DNS/SPF/DMARC, SSL y vencimiento, monitores HTTP/TCP/SSL con historial y alertas |
| Terminal | Servicio aparte (`terminal/server.mjs`, ssh2 + WebSocket). Ticket de un solo uso con 2FA reciente, sesión registrada, comandos guardados, confirmación ante comandos peligrosos, huella del host fijada en la primera conexión, cierre por inactividad |
| GitHub | Repos, PRs, issues, Actions (ejecutar y repetir workflows), commits, releases y changelog; vincular repos a proyectos |
| Facturación | Invoice Studio (facturas y cotizaciones), clientes, ITBIS 18/16/exento, retenciones de ITBIS e ISR, DOP/USD, cobros, recordatorios, envío por correo con PDF y XML, notas de crédito |
| e-CF (DGII) | Emisión electrónica E31, E32, E33, E34, E44 y E45: secuencias e-NCF, XML, firma con tu certificado .p12, autenticación por semilla, envío, consulta de estado, resumen RFCE para consumo < RD$250 000, QR y código de seguridad |
| Equipo | Directorio, roles, invitaciones y miembros por proyecto |
| Proyectos | Las pestañas Facturación, GitHub, Correos, Calendario, Dominios y servidores y Equipo ya muestran los datos de cada proyecto |
| Alertas | Campana en Matrix + correo al Owner + webhook opcional |

## Fase 1 — Fundación

| Área | Qué hace |
| --- | --- |
| Acceso | Login con Google y GitHub (OAuth + PKCE), lista de correos autorizados, sesiones en BD (cookie httpOnly, 30 días renovables) |
| 2FA | TOTP obligatorio (QR + clave manual), 10 códigos de respaldo, reautenticación de 15 min para acciones sensibles |
| Menú | Dos niveles: riel de módulos + panel contextual que cambia según el módulo o el proyecto abierto; paleta ⌘K |
| Proyectos | Hub por proyecto: resumen, progreso, hitos, conexiones (repo, dominio, servidor), Kanban con arrastrar y soltar, actividad y ajustes |
| Vault | Contraseñas, servidores, API keys, llaves SSH y notas cifradas con AES-256-GCM; ver/copiar/borrar pide 2FA reciente y queda registrado; generador de contraseñas |
| Actividad | Registro inmutable de accesos, cambios y acciones sensibles, filtrable |
| Ajustes | Perfil, tema, seguridad (2FA, códigos, cuentas vinculadas) y sesiones abiertas |

Los demás módulos (IA 360, Correo, Calendario, Infraestructura y terminal, GitHub, Facturación, Finanzas, Mercado, Reservas, Equipo, Música) ya tienen su sitio en el menú y en el hub de cada proyecto, y muestran «Próximamente» hasta su fase. El mapa está en `src/lib/modules.ts`.

## Stack

- Next.js 16 (App Router, Server Actions, `proxy.ts`) + React 19 + TypeScript
- MySQL 8 / MariaDB con Drizzle ORM (`src/db/schema.ts`, migraciones en `drizzle/`)
- Auth propia: `arctic` (OAuth), `@oslojs/otp` (TOTP), sesiones con hash SHA-256
- Tailwind CSS v4 con tokens compatibles con shadcn/Arc

## Puesta en marcha (local)

```bash
cp .env.example .env          # rellena los valores
npm run key:generate          # pega el resultado en MATRIX_MASTER_KEY
npm install
npx drizzle-kit migrate       # crea las tablas (necesita DATABASE_URL)
npm run dev
```

Credenciales OAuth:

- **Google** → Google Cloud Console › APIs y servicios › Credenciales › ID de cliente OAuth (aplicación web).
  URI de redirección: `${APP_URL}/api/auth/google/callback`
- **GitHub** → Settings › Developer settings › OAuth Apps › New.
  Callback: `${APP_URL}/api/auth/github/callback`

El primer usuario que entra con un correo de `MATRIX_ALLOWED_EMAILS` queda como **Owner**.

**Sin Google ni GitHub:** también se puede entrar con correo y contraseña. En `/registro` se crea la cuenta con un correo autorizado, una contraseña (mínimo 12 caracteres) y el **código de instalación** (`MATRIX_SETUP_CODE`), que impide que otra persona registre tu correo antes que tú. Las contraseñas se guardan con scrypt; 5 intentos fallidos bloquean la cuenta 15 minutos. Después del primer acceso se configura el 2FA igual que con OAuth. Deja `MATRIX_SETUP_CODE` vacío para cerrar el registro.

> **Importante:** `MATRIX_MASTER_KEY` cifra el Vault y las claves 2FA. Si se pierde, esos datos no se pueden recuperar. Guárdala fuera del servidor también.

## Despliegue en el VPS (Hostinger + CyberPanel)

1. **Base de datos:** CyberPanel › Databases › Create Database (`matrix`, usuario `matrix`). En `DATABASE_URL` usa `127.0.0.1`.
2. **Node 22 y PM2:** `node -v` (≥ 22) y `npm i -g pm2`.
3. **Código fuera de `public_html`** (así el `.env` nunca queda expuesto):
   ```bash
   cd /home/<sitio>
   git clone https://github.com/jualfo/Matrix.git matrix-app && cd matrix-app
   cp .env.example .env && nano .env    # APP_URL=https://matrix.tudominio.com
   bash scripts/deploy.sh
   ```
4. **Proxy inverso en OpenLiteSpeed** (CyberPanel › Websites › el sitio › vHost Conf):
   ```
   extprocessor matrix {
     type                    proxy
     address                 127.0.0.1:3100
     maxConns                100
     initTimeout             60
     retryTimeout            0
     respBuffer              0
   }
   context / {
     type                    proxy
     handler                 matrix
     addDefaultCharset       off
   }
   ```
   Reinicia LiteSpeed y emite el SSL desde CyberPanel.
5. Actualizaciones posteriores: `bash scripts/deploy.sh`.

## App instalable (PWA)

Matrix se instala como app: en Android/Chrome, menú › **Instalar app**; en iPhone, Safari › Compartir › **Añadir a pantalla de inicio**.
`src/app/manifest.ts` define nombre, iconos (`public/icons`) y accesos directos; `public/sw.js` guarda solo archivos estáticos
y muestra `public/offline.html` sin conexión. Por seguridad, las páginas y los datos nunca se guardan en el dispositivo.
Al cambiar `sw.js`, sube `VERSION` para que los dispositivos tomen la nueva versión.

## Configuración de la Fase 2

### Google (Gmail y Calendar)
1. En Google Cloud Console activa **Gmail API** y **Google Calendar API** en el mismo proyecto del login.
2. Pantalla de consentimiento › añade los scopes `gmail.modify`, `gmail.send`, `calendar.events` y `calendar.readonly`.
3. Mientras la app esté en modo «Testing», Google caduca los permisos cada 7 días. Para uso personal pásala a «In production» (verás un aviso de app no verificada al conectar; es normal porque la app es tuya).
4. En Matrix: **Correo › Cuentas › Conectar Gmail**. Repite con cada cuenta de Gmail.

### Correos de dominio
**Correo › Cuentas › Correo de dominio**. Hostinger: `imap.hostinger.com:993` y `smtp.hostinger.com:465`. cPanel/CyberPanel: `mail.tudominio.com` con los mismos puertos. Matrix prueba la conexión antes de guardar.

### GitHub
La OAuth App ya sirve: al entrar con GitHub se piden también `repo`, `workflow` y `read:org`. Si entras con Google, usa **GitHub › Conectar GitHub**.

### Cron (cada minuto)
```bash
crontab -e
* * * * * /root/bin/matrix-cron.sh   # lee CRON_SECRET del .env y llama a /api/cron/tick
```
Revisa monitores, DNS y SSL de los dominios, el estado de los e-CF en la DGII y, a las 9:00, las facturas vencidas y los recordatorios.

### Terminal (WebSocket)
`pm2 start ecosystem.config.cjs` arranca `matrix` (3100) y `matrix-terminal` (3101). En el vHost de OpenLiteSpeed añade, **antes** del `extprocessor` de la app:
```
websocket /terminal {
  address                 127.0.0.1:3101
}
```
y en `.env`: `TERMINAL_WS_URL=wss://tu-dominio/terminal`. El servicio solo acepta conexiones cuyo `Origin` sea `APP_URL`.
La guardia de comandos peligrosos es una red de seguridad (sigue lo que escribes), no un control absoluto: el autocompletado del shell puede esquivarla.

### Facturación electrónica (e-CF)
1. **Facturación › e-CF y DGII**: datos del emisor tal como aparecen en la DGII.
2. Sube tu certificado digital `.p12` (DigiFirma u otra entidad autorizada) y su contraseña. Se guardan cifrados.
3. Registra las secuencias e-NCF autorizadas en la Oficina Virtual.
4. Empieza en **TesteCF**, haz el set de pruebas de la DGII en **CerteCF** y, cuando te autoricen, cambia a **eCF** (producción).
5. Al emitir, Matrix asigna el e-NCF, firma el XML, lo envía y consulta el estado. Una factura emitida no se edita: se corrige con nota de crédito (E34).

> La integración usa la librería abierta [`dgii-ecf`](https://www.npmjs.com/package/dgii-ecf) para la firma y los servicios de la DGII. Antes de producción valida cada tipo de comprobante en el ambiente de certificación: la DGII rechaza un e-CF con datos fuera de formato y aun así consume el e-NCF.

## Configuración de la Fase 3

### IA con tus suscripciones
```bash
useradd -m -s /bin/bash matrixai && chmod 750 /home/matrixai
mkdir -p /opt/matrix-ai && cd /opt/matrix-ai && npm i @anthropic-ai/claude-code @openai/codex @google/gemini-cli
sudo -iu matrixai /opt/matrix-ai/node_modules/.bin/claude        # /login con tu cuenta Pro/Max
sudo -iu matrixai /opt/matrix-ai/node_modules/.bin/codex login --device-auth
sudo -iu matrixai env NO_BROWSER=true /opt/matrix-ai/node_modules/.bin/gemini
```
Matrix (como root en PM2) lanza cada CLI con el uid de `AI_RUN_USER`. La página **IA › Conexiones** muestra el estado y estos pasos.

### API y webhooks
`Authorization: Bearer mx_…` (crea la llave en **Desarrollo**). Cada webhook lleva `X-Matrix-Signature: sha256=<HMAC del cuerpo con el secreto>`.
Home Assistant: un `rest_command`/sensor REST con `GET /api/v1/resumen?formato=texto` y una automatización que lo lea en Alexa.

### Archivos
`MATRIX_FILES_DIR` debe estar fuera de `public/` y en el backup. En OpenLiteSpeed sube el límite de cuerpo de la petición si quieres archivos mayores de 100 MB.

## Scripts

| Comando | Uso |
| --- | --- |
| `npm run dev` | Desarrollo |
| `npm run build` / `npm start` | Producción |
| `npm run typecheck` · `npm run lint` · `npm test` | Comprobaciones |
| `npm run db:generate` | Nueva migración tras cambiar `schema.ts` |
| `npm run db:migrate` | Aplicar migraciones |
| `npm run key:generate` | Clave maestra nueva |

## Arc (uiarc.dev)

`components.json` ya declara el registro `@uiarc`. Para instalar un componente:

```bash
npx shadcn@latest add https://uiarc.dev/r/arc-foundation.json
npx shadcn@latest add https://uiarc.dev/r/<componente>.json
```

Los componentes propios de `src/components/ui` usan los mismos nombres de variables (`--background`, `--primary`, `--border`…), así que se pueden ir sustituyendo uno a uno sin tocar la lógica.

## Seguridad

- Ninguna ruta de la app responde sin sesión válida **y** 2FA verificado (`requireUser` / `authorize`).
- Cada Server Action comprueba su permiso (`src/lib/auth/permissions.ts`).
- Los secretos solo se descifran en el servidor y nunca se registran en logs.
- Cabeceras: `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- `.env*` está en `.gitignore`.
