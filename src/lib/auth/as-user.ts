import { AsyncLocalStorage } from "node:async_hooks";
import type { SessionWithUser } from "./session";

/**
 * Sesión prestada para el MCP de Matrix: mientras corre una herramienta, las acciones del servidor
 * ven al dueño de la llave como si hubiera entrado con 2FA, pero sin 2FA reciente, así que todo lo
 * que pide confirmar el código (bóveda, tarjetas, SSH) sigue cerrado para el MCP.
 */
export const borrowedSession = new AsyncLocalStorage<SessionWithUser>();
