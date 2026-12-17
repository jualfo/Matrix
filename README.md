# Matrix

Centro de control personal de Julio: proyectos, infraestructura, finanzas, correo e IA en un solo sistema.
La parte funcional se construye aquí; el diseño final se hará con los componentes de **Arc** ([uiarc.dev](https://uiarc.dev)).

## Estado: Fase 1 — Fundación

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
