// Servicio de terminal SSH de Matrix.
// Ejecutar con: node --env-file=.env terminal/server.mjs   (PM2: ver ecosystem.config.cjs)
// Escucha en 127.0.0.1:TERMINAL_PORT; OpenLiteSpeed/Nginx publica la ruta /terminal (WebSocket).
import http from "node:http";
import crypto from "node:crypto";
import mysql from "mysql2/promise";
import { WebSocketServer } from "ws";
import { Client } from "ssh2";
import { checkCommand, LineTracker } from "./guard.mjs";

const PORT = Number(process.env.TERMINAL_PORT ?? 3101);
const APP_ORIGIN = process.env.APP_URL ? new URL(process.env.APP_URL).origin : null;
const KEY = Buffer.from(process.env.MATRIX_MASTER_KEY ?? "", "base64");
const IDLE_MS = 30 * 60 * 1000;
const MAX_MS = 8 * 60 * 60 * 1000;

if (KEY.length !== 32) {
  console.error("MATRIX_MASTER_KEY no válida");
  process.exit(1);
}
const pool = mysql.createPool({ uri: process.env.DATABASE_URL, connectionLimit: 5, timezone: "Z" });

function open(sealed) {
  const [v, iv, tag, ct] = sealed.split(".");
  if (v !== "v1") throw new Error("formato");
  const d = crypto.createDecipheriv("aes-256-gcm", KEY, Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

async function log(actorId, verb, summary, entityId) {
  await pool
    .query("INSERT INTO activity_log (actor_id, verb, entity_type, entity_id, summary) VALUES (?, ?, 'security', ?, ?)", [actorId, verb, entityId, summary.slice(0, 300)])
    .catch(() => {});
}

/** Canjea el ticket (un solo uso, 60 s) y devuelve sesión, servidor y credencial. */
async function redeem(ticket) {
  const hash = sha256(String(ticket ?? ""));
  const [rows] = await pool.query(
    "SELECT * FROM terminal_sessions WHERE ticket_hash = ? AND started_at IS NULL AND ticket_expires_at > UTC_TIMESTAMP() LIMIT 1",
    [hash],
  );
  const session = rows[0];
  if (!session) return null;
  const [upd] = await pool.query("UPDATE terminal_sessions SET started_at = UTC_TIMESTAMP() WHERE id = ? AND started_at IS NULL", [session.id]);
  if (upd.affectedRows !== 1) return null;
  const [[server]] = await pool.query("SELECT * FROM servers WHERE id = ?", [session.server_id]);
  if (!server?.vault_item_id) return null;
  const [[item]] = await pool.query("SELECT secret FROM vault_items WHERE id = ?", [server.vault_item_id]);
  if (!item) return null;
  const [[user]] = await pool.query("SELECT id, name, role FROM users WHERE id = ?", [session.user_id]);
  if (!user || !["owner", "admin"].includes(user.role)) return null;
  return { session, server, user, secret: open(item.secret) };
}

const httpServer = http.createServer((req, res) => {
  res.writeHead(req.url === "/health" ? 200 : 404).end(req.url === "/health" ? "ok" : "");
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

httpServer.on("upgrade", (req, socket, head) => {
  if (APP_ORIGIN && req.headers.origin !== APP_ORIGIN) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    return socket.destroy();
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws) => {
  const send = (obj) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(obj));
  let ctx = null;
  let ssh = null;
  let stream = null;
  let pending = null; // comando peligroso esperando confirmación
  const tracker = new LineTracker();
  let idle;
  const touch = () => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      send({ t: "status", s: "closed", m: "Sesión cerrada por inactividad (30 min)." });
      ws.close();
    }, IDLE_MS);
  };
  const hardStop = setTimeout(() => ws.close(), MAX_MS);
  const authTimer = setTimeout(() => !ctx && ws.close(), 10_000);

  ws.on("message", async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    touch();

    if (msg.t === "auth" && !ctx) {
      try {
        ctx = await redeem(msg.ticket);
      } catch (err) {
        console.error(err);
      }
      clearTimeout(authTimer);
      if (!ctx) {
        send({ t: "status", s: "error", m: "Ticket no válido o caducado. Vuelve a abrir la terminal." });
        return ws.close();
      }
      const { server, secret } = ctx;
      send({ t: "status", s: "connecting", m: `Conectando a ${server.username}@${server.host}:${server.port}…` });
      ssh = new Client();
      ssh
        .on("ready", () => {
          ssh.shell({ term: "xterm-256color", cols: msg.cols || 120, rows: msg.rows || 32 }, (err, s) => {
            if (err) {
              send({ t: "status", s: "error", m: err.message });
              return ws.close();
            }
            stream = s;
            send({ t: "status", s: "ready" });
            s.on("data", (d) => ws.readyState === ws.OPEN && ws.send(d, { binary: true }));
            s.stderr.on("data", (d) => ws.readyState === ws.OPEN && ws.send(d, { binary: true }));
            s.on("close", () => ws.close());
          });
        })
        .on("error", (err) => {
          send({ t: "status", s: "error", m: `SSH: ${err.message}` });
          ws.close();
        })
        .connect({
          host: server.host,
          port: server.port,
          username: server.username,
          ...(server.auth_method === "key" ? { privateKey: secret } : { password: secret }),
          readyTimeout: 15_000,
          keepaliveInterval: 15_000,
          hostHash: "sha256",
          // Confía en la llave del host la primera vez y avisa si cambia después.
          hostVerifier: (fingerprint) => {
            if (!server.host_fingerprint) {
              pool.query("UPDATE servers SET host_fingerprint = ? WHERE id = ?", [fingerprint, server.id]).catch(() => {});
              return true;
            }
            if (server.host_fingerprint === fingerprint) return true;
            send({ t: "status", s: "error", m: "La llave del servidor cambió. Conexión bloqueada por seguridad (posible suplantación). Revísalo y borra la huella guardada si el cambio es tuyo." });
            log(ctx.user.id, "terminal.hostkey_mismatch", `Llave de host distinta en ${server.name}`, server.id);
            return false;
          },
        });
      return;
    }

    if (!ctx || !stream) return;

    if (msg.t === "i" && typeof msg.d === "string") {
      if (pending) return; // esperando confirmación
      const lines = tracker.feed(msg.d);
      for (const { line, index } of lines) {
        const why = checkCommand(line);
        await pool.query("INSERT INTO terminal_commands (session_id, command, blocked) VALUES (?, ?, ?)", [ctx.session.id, line.slice(0, 4000), why ? 1 : 0]).catch(() => {});
        if (why) {
          // Envía lo escrito hasta antes del Enter y pide confirmación.
          stream.write(msg.d.slice(0, index));
          pending = { rest: msg.d.slice(index), command: line };
          send({ t: "confirm", command: line, why });
          return;
        }
      }
      stream.write(msg.d);
    } else if (msg.t === "confirm" && pending) {
      log(ctx.user.id, "terminal.dangerous_confirmed", `Confirmó en ${ctx.server.name}: ${pending.command}`, ctx.server.id);
      stream.write(pending.rest);
      pending = null;
    } else if (msg.t === "cancel" && pending) {
      stream.write("\x15"); // Ctrl-U: borra la línea
      stream.write("\r");
      pending = null;
    } else if (msg.t === "r" && msg.c && msg.r) {
      stream.setWindow(Math.min(msg.r, 500), Math.min(msg.c, 500), 0, 0);
    }
  });

  ws.on("close", async () => {
    clearTimeout(idle);
    clearTimeout(hardStop);
    clearTimeout(authTimer);
    try {
      ssh?.end();
    } catch {}
    if (ctx) {
      await pool.query("UPDATE terminal_sessions SET ended_at = UTC_TIMESTAMP() WHERE id = ?", [ctx.session.id]).catch(() => {});
      await log(ctx.user.id, "terminal.closed", `Cerró la terminal de ${ctx.server.name}`, ctx.server.id);
    }
  });
});

httpServer.listen(PORT, "127.0.0.1", () => console.log(`Terminal de Matrix en 127.0.0.1:${PORT}`));
