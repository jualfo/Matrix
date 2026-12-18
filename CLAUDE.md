@AGENTS.md

# Matrix — convenciones

- Idioma de la interfaz y los mensajes: español (República Dominicana). Código y nombres de archivos en inglés.
- Funcional primero; lo visual se hará con Arc (uiarc.dev). No inventar estilos complejos: usar `src/components/ui` y los tokens de `globals.css`.
- Toda página dentro de `(app)` pasa por `requireUser()` (layout). Toda Server Action empieza con `authorize("<permiso>")`; las sensibles con `authorizeStepUp()`.
- Cualquier cambio de datos llama a `recordActivity()`.
- Secretos: `seal()` / `open()` de `src/lib/vault.ts`. Nunca guardar ni registrar secretos en claro.
- Base de datos: cambiar `src/db/schema.ts` → `npm run db:generate` → revisar el SQL en `drizzle/`.
- Módulos nuevos: añadirlos en `src/lib/modules.ts` (menú) y, si aplican a proyectos, en `src/lib/project-sections.ts`.
- Antes de subir: `npm run typecheck && npm run lint && npm test && npm run build`.
- Integraciones externas (Gmail, Calendar, GitHub, DGII) viven en `src/lib/*`; sus tokens se guardan cifrados en `integrations` y nunca llegan al navegador.
- Tareas periódicas: añadirlas a `src/app/api/cron/tick/route.ts` (se llama cada minuto).
- Alertas: `raiseAlert()` de `src/lib/alerts.ts` (con `dedupeKey` para no repetir).
- Cálculos de factura en `src/lib/billing/money.ts` y XML e-CF en `src/lib/billing/ecf-xml.ts` son puros y tienen tests: mantenerlos así.
