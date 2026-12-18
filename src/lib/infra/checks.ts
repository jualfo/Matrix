import "server-only";
import dns from "node:dns/promises";
import net from "node:net";
import tls from "node:tls";

export type DnsSnapshot = Record<string, string[]>;

/** Registros DNS principales de un dominio (consulta a resolvers públicos). */
export async function dnsLookup(domain: string): Promise<DnsSnapshot> {
  const r = new dns.Resolver({ timeout: 4000, tries: 2 });
  r.setServers(["1.1.1.1", "8.8.8.8"]);
  const safe = async <T>(fn: () => Promise<T>, map: (v: T) => string[]) => {
    try {
      return map(await fn());
    } catch {
      return [];
    }
  };
  const [a, aaaa, cname, mx, txt, ns, caa, www] = await Promise.all([
    safe(() => r.resolve4(domain), (v) => v),
    safe(() => r.resolve6(domain), (v) => v),
    safe(() => r.resolveCname(domain), (v) => v),
    safe(() => r.resolveMx(domain), (v) => v.sort((x, y) => x.priority - y.priority).map((m) => `${m.priority} ${m.exchange}`)),
    safe(() => r.resolveTxt(domain), (v) => v.map((t) => t.join(""))),
    safe(() => r.resolveNs(domain), (v) => v.sort()),
    safe(() => r.resolveCaa(domain), (v) => v.map((c) => `${c.critical} ${Object.entries(c).filter(([k]) => k !== "critical").map(([k, val]) => `${k} "${val}"`).join(" ")}`)),
    safe(() => r.resolve4(`www.${domain}`), (v) => v),
  ]);
  return { A: a, AAAA: aaaa, CNAME: cname, MX: mx, TXT: txt, NS: ns, CAA: caa, "A (www)": www };
}

/** Pistas útiles a partir de los registros (SPF, DMARC, MX…). */
export async function dnsHints(domain: string, snap: DnsSnapshot) {
  const hints: { ok: boolean; text: string }[] = [];
  hints.push(snap.A.length || snap.CNAME.length ? { ok: true, text: "El dominio resuelve" } : { ok: false, text: "El dominio no tiene registro A/CNAME" });
  hints.push(snap.MX.length ? { ok: true, text: `Correo: ${snap.MX.length} registro(s) MX` } : { ok: false, text: "Sin registros MX: no recibe correo" });
  const spf = snap.TXT.find((t) => t.toLowerCase().startsWith("v=spf1"));
  hints.push(spf ? { ok: true, text: "SPF configurado" } : { ok: false, text: "Falta SPF (TXT v=spf1…): los correos pueden ir a spam" });
  try {
    const dmarc = (await dns.resolveTxt(`_dmarc.${domain}`)).map((t) => t.join("")).find((t) => t.startsWith("v=DMARC1"));
    hints.push(dmarc ? { ok: true, text: "DMARC configurado" } : { ok: false, text: "Falta DMARC (_dmarc)" });
  } catch {
    hints.push({ ok: false, text: "Falta DMARC (_dmarc)" });
  }
  return hints;
}

export type SslInfo = { validTo: Date; validFrom: Date; issuer: string; subject: string; altNames: string[]; daysLeft: number; authorized: boolean; error?: string };

export function sslInfo(host: string, port = 443, timeoutMs = 8000): Promise<SslInfo> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: timeoutMs }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      if (!cert || !cert.valid_to) return reject(new Error("Sin certificado"));
      const validTo = new Date(cert.valid_to);
      resolve({
        validTo,
        validFrom: new Date(cert.valid_from),
        issuer: String(cert.issuer?.O ?? cert.issuer?.CN ?? ""),
        subject: String(cert.subject?.CN ?? ""),
        altNames: (cert.subjectaltname ?? "").split(",").map((s) => s.trim().replace(/^DNS:/, "")).filter(Boolean),
        daysLeft: Math.floor((validTo.getTime() - Date.now()) / 86400000),
        authorized: socket.authorized,
        error: socket.authorized ? undefined : String(socket.authorizationError ?? ""),
      });
    });
    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error("Tiempo de espera agotado"));
    });
    socket.on("error", (e) => reject(e));
  });
}

export type CheckResult = { ok: boolean; statusCode?: number; latencyMs: number; error?: string };

export async function httpCheck(url: string, opts: { expectStatus?: number | null; keyword?: string | null; timeoutMs?: number } = {}): Promise<CheckResult> {
  const started = performance.now();
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
      headers: { "User-Agent": "Matrix-Monitor/1.0" },
      cache: "no-store",
    });
    const latencyMs = Math.round(performance.now() - started);
    const body = opts.keyword ? await res.text() : (await res.body?.cancel(), "");
    const statusOk = opts.expectStatus ? res.status === opts.expectStatus : res.status < 400;
    if (!statusOk) return { ok: false, statusCode: res.status, latencyMs, error: `HTTP ${res.status}` };
    if (opts.keyword && !body.includes(opts.keyword)) return { ok: false, statusCode: res.status, latencyMs, error: `No aparece «${opts.keyword}»` };
    return { ok: true, statusCode: res.status, latencyMs };
  } catch (err) {
    return { ok: false, latencyMs: Math.round(performance.now() - started), error: errText(err) };
  }
}

export function tcpCheck(target: string, timeoutMs = 8000): Promise<CheckResult> {
  const [host, portStr] = target.split(":");
  const port = Number(portStr || 22);
  const started = performance.now();
  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: timeoutMs }, () => {
      socket.end();
      resolve({ ok: true, latencyMs: Math.round(performance.now() - started) });
    });
    socket.on("timeout", () => {
      socket.destroy();
      resolve({ ok: false, latencyMs: timeoutMs, error: "Tiempo de espera agotado" });
    });
    socket.on("error", (e) => resolve({ ok: false, latencyMs: Math.round(performance.now() - started), error: errText(e) }));
  });
}

export function errText(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
    return (cause?.code ?? cause?.message ?? err.message).slice(0, 280);
  }
  return "Error";
}
