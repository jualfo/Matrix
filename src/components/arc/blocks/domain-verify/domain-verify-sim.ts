/** Types, record templates and the simulated DNS checker behind the no-props demo. Nothing here queries real DNS. */

export type DnsRecordType = "A" | "AAAA" | "CNAME" | "TXT" | "CAA" | "MX";

export interface DnsRecord {
  /** Stable id used to match check results to rows. */
  id: string;
  type: DnsRecordType;
  /** Host name relative to the zone, for example "app" or "@". */
  name: string;
  /** The exact value the customer pastes into their DNS provider. */
  value: string;
  /** Short muted line under the row that explains why the record exists. */
  purpose?: string;
}

/** Result for one record from a single check. */
export interface RecordCheck {
  id: string;
  /** valid: matches. missing: not visible yet (still propagating). invalid: a conflicting value was found. */
  status: "valid" | "missing" | "invalid";
  /** Short detail for the meta line, such as "Seen in 1 of 3 regions". */
  detail?: string;
  /** For invalid records: the value that was actually found. */
  found?: string;
  /** For invalid records: one short sentence that tells the customer how to fix it. */
  fix?: string;
}

export interface VerifyResult {
  records: RecordCheck[];
  /** How many resolver regions see the expected records. */
  regions: { propagated: number; total: number };
}

export interface Certificate {
  issuer: string;
  /** Display string, for example "Jan 25, 2027". */
  renews: string;
}

export interface VerifyContext {
  signal: AbortSignal;
  /** Index of this poll within the current check run, starting at 0. */
  attempt: number;
  /** How many check runs came before this one for the same domain (0 on the first Verify). */
  run: number;
}

export const DEFAULT_DOMAIN = "app.acme.com";
export const DEFAULT_TARGET = "edge.northwind.app";

const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Strips a pasted protocol, path, port and trailing dot, and lowercases the rest. */
export function normalizeDomain(input: string) {
  return input.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/[/?#:].*$/, "").replace(/\.$/, "");
}

export function isValidDomain(domain: string) {
  return DOMAIN_PATTERN.test(domain);
}

/** A stable 16 character hex token per domain, so the TXT value looks real and never changes between renders. */
function token(domain: string) {
  let a = 0x811c9dc5, b = 0x01000193;
  for (const char of domain) {
    a = Math.imul(a ^ char.charCodeAt(0), 0x01000193) >>> 0;
    b = Math.imul(b ^ char.charCodeAt(0), 0x85ebca6b) >>> 0;
  }
  return (a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0")).slice(0, 16);
}

/** The records a hosting platform asks for: a CNAME (or an A record on an apex), an ownership TXT and a CAA for SSL. */
export function buildRecords(domain: string, target = DEFAULT_TARGET): DnsRecord[] {
  const labels = domain.split(".");
  const apex = labels.length <= 2;
  const host = apex ? "@" : labels.slice(0, -2).join(".");
  return [
    apex
      ? { id: "route", type: "A", name: "@", value: "203.0.113.24", purpose: "Routes traffic to Northwind" }
      : { id: "route", type: "CNAME", name: host, value: target, purpose: "Routes traffic to Northwind" },
    { id: "owner", type: "TXT", name: apex ? "_northwind" : `_northwind.${host}`, value: `northwind-verify=${token(domain)}`, purpose: "Proves you own the domain" },
    { id: "ssl", type: "CAA", name: host, value: `0 issue "letsencrypt.org"`, purpose: "Lets Let's Encrypt issue the certificate" },
  ];
}

export function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  });
}

export async function simulatedRecords(domain: string, signal: AbortSignal) {
  await wait(520, signal);
  return buildRecords(domain);
}

/**
 * The scripted checker. The first run finds the ownership TXT at once, sees the CAA arrive, then finds the CNAME
 * proxied by Cloudflare (a real and common mistake) and stops with a fix. Any later run behaves as if the fix was made:
 * the corrected CNAME reaches 2 of 3 regions, then all 3.
 */
export async function simulatedVerify(_domain: string, records: DnsRecord[], { signal, attempt, run }: VerifyContext): Promise<VerifyResult> {
  await wait(620, signal);
  const route = records.find(record => record.id === "route");
  const proxied = route?.type === "CNAME" ? "104.21.48.112" : "172.67.141.9";
  const seen = (count: number) => `Seen in ${count} of 3 regions`;
  const pick = (id: string, check: Omit<RecordCheck, "id">): RecordCheck => ({ id, ...check });
  const valid = (id: string) => pick(id, { status: "valid", detail: "Matches in all regions" });
  if (run === 0) {
    if (attempt === 0) return { regions: { propagated: 1, total: 3 }, records: [pick("route", { status: "missing", detail: "Not found yet" }), valid("owner"), pick("ssl", { status: "missing", detail: seen(1) })] };
    return { regions: { propagated: 2, total: 3 }, records: [pick("route", { status: "invalid", found: proxied, fix: "Set the Cloudflare proxy status to DNS only." }), valid("owner"), valid("ssl")] };
  }
  if (attempt === 0) return { regions: { propagated: 2, total: 3 }, records: [pick("route", { status: "missing", detail: `Updated value ${seen(2).toLowerCase()}` }), valid("owner"), valid("ssl")] };
  return { regions: { propagated: 3, total: 3 }, records: [valid("route"), valid("owner"), valid("ssl")] };
}

/** Let's Encrypt certificates last 90 days; on Oct 27, 2026 that renews on Jan 25, 2027. */
export async function simulatedCertificate(_domain: string, signal: AbortSignal): Promise<Certificate> {
  await wait(1100, signal);
  return { issuer: "Let's Encrypt", renews: "Jan 25, 2027" };
}
