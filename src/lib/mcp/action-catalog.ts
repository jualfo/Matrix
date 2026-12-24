// Generado por scripts/gen-mcp-catalog.py a partir de src/lib/actions. No editar a mano: vuelve a correr el script.
export type CatalogEntry = { id: string; mod: string; fn: string; kind: "form" | "prevForm" | "args"; read: boolean; doc: string; fields?: string[]; params?: string[]; types?: string[] };
export const ACTION_CATALOG: CatalogEntry[] = [
 {
  "id": "ai.renameConversation",
  "mod": "ai",
  "fn": "renameConversation",
  "kind": "args",
  "params": [
   "id",
   "title"
  ],
  "types": [
   "string",
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "ai.togglePin",
  "mod": "ai",
  "fn": "togglePin",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "ai.deleteConversation",
  "mod": "ai",
  "fn": "deleteConversation",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "ai.savePrompt",
  "mod": "ai",
  "fn": "savePrompt",
  "kind": "prevForm",
  "fields": [
   "body",
   "id",
   "title"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "ai.deletePrompt",
  "mod": "ai",
  "fn": "deletePrompt",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "ai.updateConversation",
  "mod": "ai",
  "fn": "updateConversation",
  "kind": "args",
  "params": [
   "id",
   "input"
  ],
  "types": [
   "string",
   "z.input<typeof convOp>"
  ],
  "read": false,
  "doc": "Menú «…» de cada conversación en la barra lateral de IA."
 },
 {
  "id": "ai.rateAiMessage",
  "mod": "ai",
  "fn": "rateAiMessage",
  "kind": "args",
  "params": [
   "input"
  ],
  "types": [
   "{ id: string; rating: \"up\" | \"down\" | null; reasons: string[]; comment: string }"
  ],
  "read": false,
  "doc": "Guarda la valoración (👍/👎) de una respuesta de la IA, con motivos y comentario."
 },
 {
  "id": "billing.saveClient",
  "mod": "billing",
  "fn": "saveClient",
  "kind": "prevForm",
  "fields": [
   "address",
   "back",
   "ccEmails",
   "contactName",
   "currency",
   "email",
   "id",
   "kind",
   "name",
   "notes",
   "phone",
   "rnc",
   "withholds"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "billing.fxRateFor",
  "mod": "billing",
  "fn": "fxRateFor",
  "kind": "args",
  "params": [
   "day"
  ],
  "types": [
   "string"
  ],
  "read": true,
  "doc": "Tasa del Banco Central para un día (venta, que es la que usa la factura), para el formulario y el MCP."
 },
 {
  "id": "billing.saveInvoice",
  "mod": "billing",
  "fn": "saveInvoice",
  "kind": "args",
  "params": [
   "payload"
  ],
  "types": [
   "InvoicePayload"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "billing.issueInvoice",
  "mod": "billing",
  "fn": "issueInvoice",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Emite: con e-CF (firma y envío a la DGII) o como factura interna sin comprobante."
 },
 {
  "id": "billing.checkEcf",
  "mod": "billing",
  "fn": "checkEcf",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": true,
  "doc": ""
 },
 {
  "id": "billing.deleteDraft",
  "mod": "billing",
  "fn": "deleteDraft",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "billing.voidInvoice",
  "mod": "billing",
  "fn": "voidInvoice",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": "Anula una factura sin e-CF. Las e-CF se anulan con una nota de crédito."
 },
 {
  "id": "billing.copyInvoice",
  "mod": "billing",
  "fn": "copyInvoice",
  "kind": "form",
  "fields": [
   "as",
   "id"
  ],
  "read": false,
  "doc": "Copia una factura/cotización a un borrador nuevo (cotización → factura, duplicar, nota de crédito)."
 },
 {
  "id": "billing.convertQuote",
  "mod": "billing",
  "fn": "convertQuote",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Convierte una cotización en un borrador de factura (e-CF 31 por defecto) y devuelve su id."
 },
 {
  "id": "billing.addPayment",
  "mod": "billing",
  "fn": "addPayment",
  "kind": "prevForm",
  "fields": [
   "amount",
   "invoiceId",
   "method",
   "paidOn",
   "reference"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "billing.deletePayment",
  "mod": "billing",
  "fn": "deletePayment",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "billing.emailInvoice",
  "mod": "billing",
  "fn": "emailInvoice",
  "kind": "prevForm",
  "fields": [
   "accountId",
   "body",
   "cc",
   "id",
   "subject",
   "to"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "billing.saveBillingProfile",
  "mod": "billing",
  "fn": "saveBillingProfile",
  "kind": "prevForm",
  "fields": [
   "logo"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "billing.testDgii",
  "mod": "billing",
  "fn": "testDgii",
  "kind": "args",
  "params": [],
  "types": [],
  "read": true,
  "doc": ""
 },
 {
  "id": "billing.addSequence",
  "mod": "billing",
  "fn": "addSequence",
  "kind": "prevForm",
  "fields": [
   "expiresAt",
   "from",
   "to",
   "type"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "billing.refreshDgiiRnc",
  "mod": "billing",
  "fn": "refreshDgiiRnc",
  "kind": "args",
  "params": [],
  "types": [],
  "read": false,
  "doc": "Vuelve a descargar el padrón de RNC de la DGII en segundo plano."
 },
 {
  "id": "billing.updateInvoiceDetails",
  "mod": "billing",
  "fn": "updateInvoiceDetails",
  "kind": "prevForm",
  "fields": [
   "dueDate",
   "id",
   "notes",
   "paymentInfo",
   "projectId",
   "reminders",
   "terms"
  ],
  "read": false,
  "doc": "Lo que no va en el comprobante fiscal se puede cambiar siempre: proyecto, notas, términos, datos de pago y recordatorios. La fecha de pago solo si la factura no es un e-CF (en un e-CF a crédito va dentro del XML firmado como FechaLimitePago).\n"
 },
 {
  "id": "billing.deleteDraftById",
  "mod": "billing",
  "fn": "deleteDraftById",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Igual que deleteDraft pero sin salir de la página (para el estudio de facturas)."
 },
 {
  "id": "booking.saveBookingType",
  "mod": "booking",
  "fn": "saveBookingType",
  "kind": "prevForm",
  "fields": [
   "availability",
   "bufferMin",
   "color",
   "description",
   "durationMin",
   "id",
   "integrationId",
   "location",
   "maxDaysAhead",
   "meet",
   "minNoticeHours",
   "name",
   "slug"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "booking.toggleBookingType",
  "mod": "booking",
  "fn": "toggleBookingType",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "booking.bookSlot",
  "mod": "booking",
  "fn": "bookSlot",
  "kind": "prevForm",
  "fields": [
   "email",
   "name",
   "notes",
   "phone",
   "slug",
   "start",
   "website"
  ],
  "read": false,
  "doc": "Reserva pública (sin sesión)."
 },
 {
  "id": "booking.cancelByToken",
  "mod": "booking",
  "fn": "cancelByToken",
  "kind": "form",
  "fields": [
   "token"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "booking.cancelBookingAdmin",
  "mod": "booking",
  "fn": "cancelBookingAdmin",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "budget.readBudget",
  "mod": "budget",
  "fn": "readBudget",
  "kind": "args",
  "params": [
   "month"
  ],
  "types": [
   "string"
  ],
  "read": true,
  "doc": ""
 },
 {
  "id": "budget.saveBudget",
  "mod": "budget",
  "fn": "saveBudget",
  "kind": "args",
  "params": [
   "month",
   "amount"
  ],
  "types": [
   "string",
   "number"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "calendar.createEvent",
  "mod": "calendar",
  "fn": "createEvent",
  "kind": "prevForm",
  "fields": [
   "allDay",
   "day",
   "end",
   "endDay",
   "location",
   "notes",
   "projectId",
   "start",
   "target",
   "title"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "calendar.deleteEvent",
  "mod": "calendar",
  "fn": "deleteEvent",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "calendar.updateCalendarItem",
  "mod": "calendar",
  "fn": "updateCalendarItem",
  "kind": "prevForm",
  "fields": [
   "allDay",
   "day",
   "end",
   "endDay",
   "itemId",
   "location",
   "notes",
   "projectId",
   "start",
   "title"
  ],
  "read": false,
  "doc": "Edita un evento de Matrix (\"m:<id>\") o de Google Calendar (\"g:<integración>:<evento>\")."
 },
 {
  "id": "calendar.deleteCalendarItem",
  "mod": "calendar",
  "fn": "deleteCalendarItem",
  "kind": "args",
  "params": [
   "itemId"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "calendar.loadCalendarRange",
  "mod": "calendar",
  "fn": "loadCalendarRange",
  "kind": "args",
  "params": [
   "fromDay",
   "toDay"
  ],
  "types": [
   "string",
   "string"
  ],
  "read": true,
  "doc": "Los elementos del calendario entre dos días (YYYY-MM-DD, el final exclusivo)."
 },
 {
  "id": "calendar.saveBoardEvent",
  "mod": "calendar",
  "fn": "saveBoardEvent",
  "kind": "args",
  "params": [
   "raw"
  ],
  "types": [
   "BoardEventInput"
  ],
  "read": false,
  "doc": "Crea o guarda un evento movido, estirado, renombrado o pasado a otro calendario. Devuelve su id."
 },
 {
  "id": "dev.revokeApiKeyById",
  "mod": "dev",
  "fn": "revokeApiKeyById",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.revokeApiKey",
  "mod": "dev",
  "fn": "revokeApiKey",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.createWebhook",
  "mod": "dev",
  "fn": "createWebhook",
  "kind": "prevForm",
  "fields": [
   "events",
   "name",
   "projectId",
   "url"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.toggleWebhook",
  "mod": "dev",
  "fn": "toggleWebhook",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.deleteWebhook",
  "mod": "dev",
  "fn": "deleteWebhook",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.pingWebhook",
  "mod": "dev",
  "fn": "pingWebhook",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": "Envía un evento «ping» de prueba."
 },
 {
  "id": "dev.redeliver",
  "mod": "dev",
  "fn": "redeliver",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.createBin",
  "mod": "dev",
  "fn": "createBin",
  "kind": "form",
  "fields": [
   "name"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.updateBin",
  "mod": "dev",
  "fn": "updateBin",
  "kind": "form",
  "fields": [
   "id",
   "responseBody",
   "responseStatus"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.clearBin",
  "mod": "dev",
  "fn": "clearBin",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.deleteBin",
  "mod": "dev",
  "fn": "deleteBin",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.deleteLibraryEntry",
  "mod": "dev",
  "fn": "deleteLibraryEntry",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dev.disconnectIntegration",
  "mod": "dev",
  "fn": "disconnectIntegration",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Desconectar desde el bloque de Integraciones: solo las que Matrix sabe deshacer del todo."
 },
 {
  "id": "dns.disconnectGodaddy",
  "mod": "dns",
  "fn": "disconnectGodaddy",
  "kind": "args",
  "params": [],
  "types": [],
  "read": false,
  "doc": ""
 },
 {
  "id": "dns.importGodaddyDomains",
  "mod": "dns",
  "fn": "importGodaddyDomains",
  "kind": "args",
  "params": [],
  "types": [],
  "read": false,
  "doc": "Añade a Matrix los dominios de GoDaddy que falten y los asocia al servidor al que apuntan."
 },
 {
  "id": "dns.saveDnsRecord",
  "mod": "dns",
  "fn": "saveDnsRecord",
  "kind": "prevForm",
  "fields": [
   "data",
   "domainId",
   "name",
   "original",
   "priority",
   "ttl",
   "type"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dns.deleteDnsRecord",
  "mod": "dns",
  "fn": "deleteDnsRecord",
  "kind": "prevForm",
  "fields": [
   "domainId",
   "key"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "dns.restoreDnsBackup",
  "mod": "dns",
  "fn": "restoreDnsBackup",
  "kind": "prevForm",
  "fields": [
   "domainId",
   "index"
  ],
  "read": false,
  "doc": "Vuelve la zona al estado de una copia del historial (solo los tipos editables)."
 },
 {
  "id": "domain-verify.verifyDomainRecords",
  "mod": "domain-verify",
  "fn": "verifyDomainRecords",
  "kind": "args",
  "params": [
   "domain",
   "records"
  ],
  "types": [
   "string",
   "Rec[]"
  ],
  "read": true,
  "doc": "Revisa cada registro esperado contra tres DNS públicos."
 },
 {
  "id": "domain-verify.domainCertificate",
  "mod": "domain-verify",
  "fn": "domainCertificate",
  "kind": "args",
  "params": [
   "domain"
  ],
  "types": [
   "string"
  ],
  "read": true,
  "doc": "Certificado SSL que sirve hoy el dominio."
 },
 {
  "id": "env-vars.syncEnvVariables",
  "mod": "env-vars",
  "fn": "syncEnvVariables",
  "kind": "args",
  "params": [
   "projectId",
   "input"
  ],
  "types": [
   "string | null",
   "unknown[]"
  ],
  "read": false,
  "doc": "Guarda el estado del bloque: crea, cambia y quita variables. En la biblioteca, quitar borra; dentro de un proyecto, quitar solo le retira el acceso (la variable sigue en la biblioteca).\n"
 },
 {
  "id": "env-vars.setEnvAccess",
  "mod": "env-vars",
  "fn": "setEnvAccess",
  "kind": "args",
  "params": [
   "projectId",
   "ids",
   "grant"
  ],
  "types": [
   "string",
   "string[]",
   "boolean"
  ],
  "read": false,
  "doc": "Da o quita a un proyecto el acceso a variables de la biblioteca."
 },
 {
  "id": "file-requests.createFileRequest",
  "mod": "file-requests",
  "fn": "createFileRequest",
  "kind": "args",
  "params": [
   "raw"
  ],
  "types": [
   "z.input<typeof createSchema>"
  ],
  "read": false,
  "doc": "Crea la solicitud y su enlace; si hay correo y se pide, se lo envía al cliente."
 },
 {
  "id": "file-requests.resendFileRequest",
  "mod": "file-requests",
  "fn": "resendFileRequest",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Vuelve a enviar el correo con el enlace (si venció, lo extiende 7 días)."
 },
 {
  "id": "file-requests.setFileRequestOpen",
  "mod": "file-requests",
  "fn": "setFileRequestOpen",
  "kind": "args",
  "params": [
   "id",
   "openIt",
   "days"
  ],
  "types": [
   "string",
   "boolean",
   ""
  ],
  "read": false,
  "doc": "Cierra el enlace (el cliente ya no puede subir) o lo vuelve a abrir por N días."
 },
 {
  "id": "file-requests.deleteFileRequest",
  "mod": "file-requests",
  "fn": "deleteFileRequest",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Borra la solicitud (el enlace deja de funcionar). Los archivos recibidos se quedan en Archivos."
 },
 {
  "id": "files.deleteFile",
  "mod": "files",
  "fn": "deleteFile",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "files.renameFile",
  "mod": "files",
  "fn": "renameFile",
  "kind": "form",
  "fields": [
   "folder",
   "id",
   "name"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "finance.saveEntry",
  "mod": "finance",
  "fn": "saveEntry",
  "kind": "prevForm",
  "fields": [
   "accountId",
   "amount",
   "category",
   "currency",
   "date",
   "description",
   "exchangeRate",
   "expenseType",
   "id",
   "itbis",
   "kind",
   "ncf",
   "notes",
   "paymentMethod",
   "person",
   "projectId",
   "receiptFileId",
   "scope",
   "supplierName",
   "supplierRnc"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "finance.deleteEntry",
  "mod": "finance",
  "fn": "deleteEntry",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "finance.saveGoal",
  "mod": "finance",
  "fn": "saveGoal",
  "kind": "prevForm",
  "fields": [
   "current",
   "dueDate",
   "id",
   "metric",
   "name",
   "target"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "finance.deleteGoal",
  "mod": "finance",
  "fn": "deleteGoal",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "finance.checkInGoal",
  "mod": "finance",
  "fn": "checkInGoal",
  "kind": "args",
  "params": [
   "input"
  ],
  "types": [
   "{ id: string; value: number; note?: string }"
  ],
  "read": false,
  "doc": "Anota el avance de una meta manual (las de ingresos se actualizan solas)."
 },
 {
  "id": "finance.saveAccount",
  "mod": "finance",
  "fn": "saveAccount",
  "kind": "prevForm",
  "fields": [
   "closingDay",
   "color",
   "creditLimit",
   "currency",
   "dueDay",
   "id",
   "institution",
   "kind",
   "last4",
   "name",
   "openingBalance",
   "owner",
   "scope",
   "tracksMoney"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "finance.saveTransfer",
  "mod": "finance",
  "fn": "saveTransfer",
  "kind": "prevForm",
  "fields": [
   "amount",
   "amountTo",
   "date",
   "fromAccountId",
   "note",
   "toAccountId"
  ],
  "read": false,
  "doc": "Mueve dinero entre dos cuentas propias (pagar la tarjeta, pasar a ahorros…): no es gasto ni ingreso."
 },
 {
  "id": "finance.deleteTransfer",
  "mod": "finance",
  "fn": "deleteTransfer",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "finance.archiveAccount",
  "mod": "finance",
  "fn": "archiveAccount",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "github.dispatchWorkflow",
  "mod": "github",
  "fn": "dispatchWorkflow",
  "kind": "prevForm",
  "fields": [
   "ref",
   "repo",
   "workflowId"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "github.rerunWorkflow",
  "mod": "github",
  "fn": "rerunWorkflow",
  "kind": "form",
  "fields": [
   "repo",
   "runId"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "github.createGithubIssue",
  "mod": "github",
  "fn": "createGithubIssue",
  "kind": "prevForm",
  "fields": [
   "body",
   "repo",
   "taskId",
   "title"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "github.linkRepoToProject",
  "mod": "github",
  "fn": "linkRepoToProject",
  "kind": "form",
  "fields": [
   "projectId",
   "repo"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "github.aiReleaseNotes",
  "mod": "github",
  "fn": "aiReleaseNotes",
  "kind": "args",
  "params": [
   "repo",
   "days"
  ],
  "types": [
   "string",
   "number"
  ],
  "read": true,
  "doc": "Notas de versión en español, escritas por la IA (suscripción del usuario) a partir de los commits desde la última release."
 },
 {
  "id": "ha.disconnectHa",
  "mod": "ha",
  "fn": "disconnectHa",
  "kind": "args",
  "params": [],
  "types": [],
  "read": false,
  "doc": ""
 },
 {
  "id": "ha.haCall",
  "mod": "ha",
  "fn": "haCall",
  "kind": "args",
  "params": [
   "domain",
   "service",
   "data",
   "opts"
  ],
  "types": [
   "string",
   "string",
   "Record<string, unknown>",
   "{ confirmed?: boolean; response?: boolean } = {}"
  ],
  "read": false,
  "doc": "Cualquier servicio de Home Assistant (el portal hace lo mismo que HA). Los críticos (reiniciar o detener HA, desbloquear, desarmar…) exigen `confirmed` y quedan en la actividad; todo lo que no sea encender/apagar cosas también se registra.\n"
 },
 {
  "id": "ha.haTemplate",
  "mod": "ha",
  "fn": "haTemplate",
  "kind": "args",
  "params": [
   "template"
  ],
  "types": [
   "string"
  ],
  "read": true,
  "doc": ""
 },
 {
  "id": "ha.haFireEvent",
  "mod": "ha",
  "fn": "haFireEvent",
  "kind": "args",
  "params": [
   "type",
   "data"
  ],
  "types": [
   "string",
   "Record<string, unknown>"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "ha.haSetState",
  "mod": "ha",
  "fn": "haSetState",
  "kind": "args",
  "params": [
   "entityId",
   "state",
   "attributes"
  ],
  "types": [
   "string",
   "string",
   "Record<string, unknown>"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "ha.haCheckConfig",
  "mod": "ha",
  "fn": "haCheckConfig",
  "kind": "args",
  "params": [],
  "types": [],
  "read": true,
  "doc": ""
 },
 {
  "id": "ha.haLoadConfig",
  "mod": "ha",
  "fn": "haLoadConfig",
  "kind": "args",
  "params": [
   "k",
   "id"
  ],
  "types": [
   "ConfigKind",
   "string"
  ],
  "read": true,
  "doc": ""
 },
 {
  "id": "ha.haSaveConfig",
  "mod": "ha",
  "fn": "haSaveConfig",
  "kind": "args",
  "params": [
   "k",
   "id",
   "config"
  ],
  "types": [
   "ConfigKind",
   "string",
   "Record<string, unknown>"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "ha.haDeleteConfig",
  "mod": "ha",
  "fn": "haDeleteConfig",
  "kind": "args",
  "params": [
   "k",
   "id"
  ],
  "types": [
   "ConfigKind",
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "ha.alexaSpeak",
  "mod": "ha",
  "fn": "alexaSpeak",
  "kind": "prevForm",
  "fields": [
   "message",
   "mode",
   "target"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.saveServer",
  "mod": "infra",
  "fn": "saveServer",
  "kind": "prevForm",
  "fields": [
   "authMethod",
   "host",
   "id",
   "name",
   "notes",
   "os",
   "panelUrl",
   "port",
   "provider",
   "username"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.deleteServer",
  "mod": "infra",
  "fn": "deleteServer",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.saveDomain",
  "mod": "infra",
  "fn": "saveDomain",
  "kind": "prevForm",
  "fields": [
   "expiresAt",
   "id",
   "monitor",
   "name",
   "notes",
   "projectId",
   "registrar",
   "serverId"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.recheckDomain",
  "mod": "infra",
  "fn": "recheckDomain",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.deleteDomain",
  "mod": "infra",
  "fn": "deleteDomain",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.linkDomainToProject",
  "mod": "infra",
  "fn": "linkDomainToProject",
  "kind": "form",
  "fields": [
   "domainId",
   "projectId"
  ],
  "read": false,
  "doc": "Asigna al proyecto un dominio que ya está en Matrix."
 },
 {
  "id": "infra.createSubdomain",
  "mod": "infra",
  "fn": "createSubdomain",
  "kind": "prevForm",
  "fields": [
   "dns",
   "label",
   "monitor",
   "parentId",
   "projectId",
   "serverId"
  ],
  "read": false,
  "doc": "Crea un subdominio de un dominio registrado y, si se pide, su registro A en GoDaddy."
 },
 {
  "id": "infra.saveMonitor",
  "mod": "infra",
  "fn": "saveMonitor",
  "kind": "prevForm",
  "fields": [
   "expectStatus",
   "id",
   "intervalSec",
   "keyword",
   "kind",
   "name",
   "projectId",
   "serverId",
   "target"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.toggleMonitor",
  "mod": "infra",
  "fn": "toggleMonitor",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.checkMonitorNow",
  "mod": "infra",
  "fn": "checkMonitorNow",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.deleteMonitor",
  "mod": "infra",
  "fn": "deleteMonitor",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "infra.markAlertsRead",
  "mod": "infra",
  "fn": "markAlertsRead",
  "kind": "form",
  "fields": [
   "id",
   "read"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "instagram.setInstagramAgent",
  "mod": "instagram",
  "fn": "setInstagramAgent",
  "kind": "prevForm",
  "fields": [
   "enabled"
  ],
  "read": false,
  "doc": "Enciende o apaga el agente de Instagram. Encendido, responde solo a personas reales."
 },
 {
  "id": "instagram.testInstagram",
  "mod": "instagram",
  "fn": "testInstagram",
  "kind": "args",
  "params": [],
  "types": [],
  "read": false,
  "doc": "Comprueba que el token de Instagram funciona. No envía nada."
 },
 {
  "id": "instagram.takeOverInstagram",
  "mod": "instagram",
  "fn": "takeOverInstagram",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": "Aparta al agente de una conversación: desde ahí la lleva Julio."
 },
 {
  "id": "instagram.deleteInstagramContact",
  "mod": "instagram",
  "fn": "deleteInstagramContact",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": "Borra a una persona y toda su conversación (p. ej. si pide eliminar sus datos)."
 },
 {
  "id": "legal.saveLegalDocument",
  "mod": "legal",
  "fn": "saveLegalDocument",
  "kind": "args",
  "params": [
   "payload"
  ],
  "types": [
   "LegalDocPayload"
  ],
  "read": false,
  "doc": "Guarda un borrador: el texto se arma con la plantilla, el cliente, el proyecto y el cuestionario."
 },
 {
  "id": "legal.sendLegalDocument",
  "mod": "legal",
  "fn": "sendLegalDocument",
  "kind": "args",
  "params": [
   "payload"
  ],
  "types": [
   "z.input<typeof sendInput>"
  ],
  "read": false,
  "doc": "Congela el contrato: arma el PDF, guarda su huella y crea un enlace único con vencimiento. Con sendEmail, se lo manda al cliente desde tu correo; el enlace también sirve para WhatsApp.\n"
 },
 {
  "id": "legal.voidLegalDocument",
  "mod": "legal",
  "fn": "voidLegalDocument",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Anula un documento (no se borra: queda con su bitácora)."
 },
 {
  "id": "legal.deleteLegalDraft",
  "mod": "legal",
  "fn": "deleteLegalDraft",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Borra un borrador que nunca se envió."
 },
 {
  "id": "legal.saveLegalTemplate",
  "mod": "legal",
  "fn": "saveLegalTemplate",
  "kind": "args",
  "params": [
   "payload"
  ],
  "types": [
   "z.input<typeof templateInput>"
  ],
  "read": false,
  "doc": "Guarda una plantilla: el texto con {{campos}} y el cuestionario en JSON."
 },
 {
  "id": "legal.duplicateLegalTemplate",
  "mod": "legal",
  "fn": "duplicateLegalTemplate",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Copia una plantilla para adaptarla sin tocar la original."
 },
 {
  "id": "mail.updateMailAccount",
  "mod": "mail",
  "fn": "updateMailAccount",
  "kind": "form",
  "fields": [
   "id",
   "label",
   "signature"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "mail.setDefaultMailAccount",
  "mod": "mail",
  "fn": "setDefaultMailAccount",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "mail.removeMailAccount",
  "mod": "mail",
  "fn": "removeMailAccount",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "mail.markOpened",
  "mod": "mail",
  "fn": "markOpened",
  "kind": "args",
  "params": [
   "mailId"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "mail.setMailFlags",
  "mod": "mail",
  "fn": "setMailFlags",
  "kind": "args",
  "params": [
   "mailId",
   "flags"
  ],
  "types": [
   "string",
   "{ read?: boolean; starred?: boolean }"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "mail.moveMail",
  "mod": "mail",
  "fn": "moveMail",
  "kind": "args",
  "params": [
   "mailId",
   "to",
   "back"
  ],
  "types": [
   "string",
   "\"archive\" | \"trash\" | \"inbox\"",
   ""
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "mail.sendComposed",
  "mod": "mail",
  "fn": "sendComposed",
  "kind": "prevForm",
  "fields": [
   "accountId",
   "body",
   "cc",
   "files",
   "html",
   "inReplyTo",
   "references",
   "scheduled",
   "subject",
   "threadId",
   "to"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "mail.bulkMail",
  "mod": "mail",
  "fn": "bulkMail",
  "kind": "args",
  "params": [
   "ids",
   "action"
  ],
  "types": [
   "string[]",
   "BulkMailAction"
  ],
  "read": false,
  "doc": "Acción sobre varios correos (de una o varias cuentas)."
 },
 {
  "id": "market.addWatch",
  "mod": "market",
  "fn": "addWatch",
  "kind": "form",
  "fields": [
   "kind",
   "name",
   "symbol"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "market.removeWatch",
  "mod": "market",
  "fn": "removeWatch",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "market.saveHolding",
  "mod": "market",
  "fn": "saveHolding",
  "kind": "prevForm",
  "fields": [
   "account",
   "avgCost",
   "currency",
   "id",
   "kind",
   "name",
   "notes",
   "quantity",
   "symbol"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "market.deleteHolding",
  "mod": "market",
  "fn": "deleteHolding",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "market.saveMarketAlert",
  "mod": "market",
  "fn": "saveMarketAlert",
  "kind": "prevForm",
  "fields": [
   "kind",
   "note",
   "op",
   "price",
   "symbol"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "market.deleteMarketAlert",
  "mod": "market",
  "fn": "deleteMarketAlert",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "music.musicControl",
  "mod": "music",
  "fn": "musicControl",
  "kind": "args",
  "params": [
   "raw"
  ],
  "types": [
   "unknown"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "music.disconnectSpotify",
  "mod": "music",
  "fn": "disconnectSpotify",
  "kind": "args",
  "params": [],
  "types": [],
  "read": false,
  "doc": ""
 },
 {
  "id": "panel.readPanel",
  "mod": "panel",
  "fn": "readPanel",
  "kind": "args",
  "params": [],
  "types": [],
  "read": true,
  "doc": ""
 },
 {
  "id": "panel.savePanel",
  "mod": "panel",
  "fn": "savePanel",
  "kind": "args",
  "params": [
   "input"
  ],
  "types": [
   "Panel"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "payables.savePayable",
  "mod": "payables",
  "fn": "savePayable",
  "kind": "prevForm",
  "fields": [
   "accountId",
   "amount",
   "category",
   "currency",
   "description",
   "dueDate",
   "expenseType",
   "id",
   "issueDate",
   "itbis",
   "notes",
   "projectId",
   "receiptFileId",
   "scope",
   "supplierName",
   "supplierRnc"
  ],
  "read": false,
  "doc": "Carga una factura por pagar (o la edita si viene «id»)."
 },
 {
  "id": "payables.markPayablePaid",
  "mod": "payables",
  "fn": "markPayablePaid",
  "kind": "prevForm",
  "fields": [
   "accountId",
   "amount",
   "date",
   "exchangeRate",
   "id",
   "itbis",
   "paymentMethod"
  ],
  "read": false,
  "doc": "Marca como pagada: crea el gasto en «Ingresos y gastos» (sale de la cuenta elegida) y lo enlaza."
 },
 {
  "id": "payables.markPayableUnpaid",
  "mod": "payables",
  "fn": "markPayableUnpaid",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Deshace el pago: borra el gasto que se creó y la deja pendiente otra vez. También reactiva una cuota saltada."
 },
 {
  "id": "payables.skipPayable",
  "mod": "payables",
  "fn": "skipPayable",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Salta una cuota (este mes no se paga) sin borrar el gasto recurrente."
 },
 {
  "id": "payables.deletePayable",
  "mod": "payables",
  "fn": "deletePayable",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Borra una factura por pagar pendiente (la factura escaneada sigue en Archivos)."
 },
 {
  "id": "payables.saveRecurring",
  "mod": "payables",
  "fn": "saveRecurring",
  "kind": "prevForm",
  "fields": [
   "accountId",
   "amount",
   "category",
   "currency",
   "description",
   "endDate",
   "expenseType",
   "frequency",
   "id",
   "leadDays",
   "notes",
   "projectId",
   "scope",
   "startDate",
   "supplierName",
   "supplierRnc"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "payables.setRecurringActive",
  "mod": "payables",
  "fn": "setRecurringActive",
  "kind": "args",
  "params": [
   "id",
   "active"
  ],
  "types": [
   "string",
   "boolean"
  ],
  "read": false,
  "doc": "Pausa o reanuda un gasto recurrente. Al pausarlo se quitan sus cuotas pendientes que aún no vencen."
 },
 {
  "id": "payables.deleteRecurring",
  "mod": "payables",
  "fn": "deleteRecurring",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Borra el gasto recurrente y sus cuotas pendientes; lo ya pagado se queda en Ingresos y gastos."
 },
 {
  "id": "planning.rescheduleTask",
  "mod": "planning",
  "fn": "rescheduleTask",
  "kind": "args",
  "params": [
   "input"
  ],
  "types": [
   "{ id: string; startDate: string | null; dueDate: string | null }"
  ],
  "read": false,
  "doc": "Cronograma: mover o estirar la barra de una tarea."
 },
 {
  "id": "planning.breakdownTask",
  "mod": "planning",
  "fn": "breakdownTask",
  "kind": "args",
  "params": [
   "taskId"
  ],
  "types": [
   "string"
  ],
  "read": true,
  "doc": "Pide a la IA (con la suscripción del usuario) que divida una tarea en subtareas con estimación."
 },
 {
  "id": "planning.createSubtasks",
  "mod": "planning",
  "fn": "createSubtasks",
  "kind": "args",
  "params": [
   "parentId",
   "items"
  ],
  "types": [
   "string",
   "Suggestion[]"
  ],
  "read": false,
  "doc": "Crea las subtareas elegidas bajo la tarea padre."
 },
 {
  "id": "planning.planPreview",
  "mod": "planning",
  "fn": "planPreview",
  "kind": "args",
  "params": [
   "input"
  ],
  "types": [
   "PlanInput"
  ],
  "read": true,
  "doc": "Propone bloques de trabajo en los huecos libres del calendario. No escribe nada."
 },
 {
  "id": "planning.planCommit",
  "mod": "planning",
  "fn": "planCommit",
  "kind": "args",
  "params": [
   "blocks"
  ],
  "types": [
   "{ taskId: string; start: number; end: number }[]"
  ],
  "read": false,
  "doc": "Reserva en Google Calendar los bloques que el usuario aceptó."
 },
 {
  "id": "planning.unscheduleTask",
  "mod": "planning",
  "fn": "unscheduleTask",
  "kind": "args",
  "params": [
   "taskId"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": "Libera una tarea para que el planificador la vuelva a proponer."
 },
 {
  "id": "project-files.fsList",
  "mod": "project-files",
  "fn": "fsList",
  "kind": "args",
  "params": [
   "projectId",
   "dir"
  ],
  "types": [
   "string",
   "string"
  ],
  "read": true,
  "doc": ""
 },
 {
  "id": "project-files.fsRead",
  "mod": "project-files",
  "fn": "fsRead",
  "kind": "args",
  "params": [
   "projectId",
   "file"
  ],
  "types": [
   "string",
   "string"
  ],
  "read": true,
  "doc": ""
 },
 {
  "id": "project-files.fsWrite",
  "mod": "project-files",
  "fn": "fsWrite",
  "kind": "args",
  "params": [
   "projectId",
   "file",
   "content",
   "expectedMtime"
  ],
  "types": [
   "string",
   "string",
   "string",
   "number"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "project-files.fsMkdir",
  "mod": "project-files",
  "fn": "fsMkdir",
  "kind": "args",
  "params": [
   "projectId",
   "dir"
  ],
  "types": [
   "string",
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "project-files.fsRename",
  "mod": "project-files",
  "fn": "fsRename",
  "kind": "args",
  "params": [
   "projectId",
   "from",
   "to"
  ],
  "types": [
   "string",
   "string",
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "project-files.fsDelete",
  "mod": "project-files",
  "fn": "fsDelete",
  "kind": "args",
  "params": [
   "projectId",
   "path"
  ],
  "types": [
   "string",
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "project-files.removeProjectFtp",
  "mod": "project-files",
  "fn": "removeProjectFtp",
  "kind": "args",
  "params": [
   "projectId"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "projects.createProject",
  "mod": "projects",
  "fn": "createProject",
  "kind": "prevForm",
  "fields": [
   "client",
   "clientId",
   "color",
   "description",
   "domain",
   "dueDate",
   "name",
   "repo",
   "server",
   "serverId",
   "serverPath"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "projects.updateProject",
  "mod": "projects",
  "fn": "updateProject",
  "kind": "prevForm",
  "fields": [
   "client",
   "clientId",
   "color",
   "description",
   "domain",
   "dueDate",
   "id",
   "name",
   "repo",
   "server",
   "serverId",
   "serverPath",
   "status"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "projects.deleteProject",
  "mod": "projects",
  "fn": "deleteProject",
  "kind": "form",
  "fields": [
   "confirm",
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "projects.createTask",
  "mod": "projects",
  "fn": "createTask",
  "kind": "prevForm",
  "fields": [
   "description",
   "dueDate",
   "estimateHours",
   "labels",
   "priority",
   "projectId",
   "startDate",
   "status",
   "title"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "projects.updateTask",
  "mod": "projects",
  "fn": "updateTask",
  "kind": "prevForm",
  "fields": [
   "description",
   "dueDate",
   "estimateHours",
   "id",
   "labels",
   "priority",
   "projectId",
   "startDate",
   "status",
   "title"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "projects.moveTask",
  "mod": "projects",
  "fn": "moveTask",
  "kind": "args",
  "params": [
   "input"
  ],
  "types": [
   "{ id: string; status: (typeof TASK_STATUSES"
  ],
  "read": false,
  "doc": "Mueve una tarea a otra columna y/o posición del Kanban."
 },
 {
  "id": "projects.deleteTask",
  "mod": "projects",
  "fn": "deleteTask",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "projects.addMilestone",
  "mod": "projects",
  "fn": "addMilestone",
  "kind": "form",
  "fields": [
   "dueDate",
   "name",
   "projectId"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "projects.toggleMilestone",
  "mod": "projects",
  "fn": "toggleMilestone",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "settings.saveNotificationRouting",
  "mod": "settings",
  "fn": "saveNotificationRouting",
  "kind": "args",
  "params": [
   "input",
   "Record<string, boolean>>; muted"
  ],
  "types": [
   "{ routing: Record<string",
   "string[] }"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "team.inviteMember",
  "mod": "team",
  "fn": "inviteMember",
  "kind": "prevForm",
  "fields": [
   "email",
   "notify",
   "role"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "team.inviteMembers",
  "mod": "team",
  "fn": "inviteMembers",
  "kind": "args",
  "params": [
   "emails",
   "role"
  ],
  "types": [
   "string[]",
   "string"
  ],
  "read": false,
  "doc": "Invita a varios correos a la vez y les envía el enlace. Devuelve las invitaciones tal como las pinta el bloque."
 },
 {
  "id": "team.resendInvitation",
  "mod": "team",
  "fn": "resendInvitation",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "team.revokeInvitationById",
  "mod": "team",
  "fn": "revokeInvitationById",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "team.changeMemberRole",
  "mod": "team",
  "fn": "changeMemberRole",
  "kind": "args",
  "params": [
   "id",
   "role"
  ],
  "types": [
   "string",
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "team.removeMemberById",
  "mod": "team",
  "fn": "removeMemberById",
  "kind": "args",
  "params": [
   "id"
  ],
  "types": [
   "string"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "team.revokeInvitation",
  "mod": "team",
  "fn": "revokeInvitation",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "team.changeRole",
  "mod": "team",
  "fn": "changeRole",
  "kind": "form",
  "fields": [
   "id",
   "role"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "team.removeMember",
  "mod": "team",
  "fn": "removeMember",
  "kind": "form",
  "fields": [
   "id"
  ],
  "read": false,
  "doc": "Quita el acceso: borra sesiones, revoca sus llaves de API y borra cuentas vinculadas e invitación. Su historial se conserva."
 },
 {
  "id": "team.addProjectMember",
  "mod": "team",
  "fn": "addProjectMember",
  "kind": "form",
  "fields": [
   "projectId",
   "role",
   "userId"
  ],
  "read": false,
  "doc": ""
 },
 {
  "id": "team.removeProjectMember",
  "mod": "team",
  "fn": "removeProjectMember",
  "kind": "form",
  "fields": [
   "projectId",
   "userId"
  ],
  "read": false,
  "doc": ""
 }
];
