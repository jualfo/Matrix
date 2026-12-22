import { createHash } from "node:crypto";
import forge from "node-forge";

/**
 * Firma digital PAdES (adbe.pkcs7.detached) sobre un PDF ya hecho, como actualización incremental.
 * Pensado para los PDF de pdfkit (tabla xref clásica, sin xref en streams). La firma es de EL PROVEEDOR
 * con su certificado .p12; el cliente no necesita certificado (acepta con código de un solo uso).
 */

const SIG_BYTES = 16_384; // espacio reservado para el PKCS#7 (en hex, el doble)
const BR_PLACEHOLDER = "/ByteRange [0 /********** /********** /**********]";

export type Signer = { key: forge.pki.PrivateKey; cert: forge.pki.Certificate; chain: forge.pki.Certificate[]; name: string };

/** Lee un .p12 (base64) con su contraseña: llave, certificado y cadena. */
export function signerFromP12(p12Base64: string, password: string): Signer {
  const asn1 = forge.asn1.fromDer(forge.util.decode64(p12Base64));
  const p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password);
  const keyBag = (p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? [])[0] ?? (p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? [])[0];
  const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []).map((b) => b.cert).filter((c): c is forge.pki.Certificate => !!c);
  if (!keyBag?.key || !certs.length) throw new Error("El certificado no trae llave privada o certificado.");
  const key = keyBag.key as forge.pki.rsa.PrivateKey;
  // El certificado del firmante es el que corresponde a la llave.
  const cert = certs.find((c) => (c.publicKey as forge.pki.rsa.PublicKey).n?.equals(key.n)) ?? certs[0];
  const cn = cert.subject.getField("CN")?.value as string | undefined;
  return { key: keyBag.key, cert, chain: certs.filter((c) => c !== cert), name: cn ?? "Firmante" };
}

const pdfString = (s: string) =>
  "(" +
  [...s]
    .map((ch) => {
      const c = ch.charCodeAt(0);
      if (ch === "(" || ch === ")" || ch === "\\") return "\\" + ch;
      return c < 32 || c > 255 ? " " : ch;
    })
    .join("") +
  ")";

function pdfDate(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

/** Tabla xref clásica: número de objeto → posición. */
function readXref(pdf: string) {
  const startxref = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(pdf)?.[1]);
  if (!Number.isFinite(startxref) || !pdf.startsWith("xref", startxref)) throw new Error("PDF sin tabla xref clásica.");
  const offsets = new Map<number, number>();
  const lines = pdf.slice(startxref).split(/\r?\n/);
  let i = 1;
  while (i < lines.length && /^\d+ \d+$/.test(lines[i].trim())) {
    const [first, count] = lines[i].trim().split(" ").map(Number);
    for (let k = 0; k < count; k++) {
      const entry = lines[i + 1 + k];
      if (entry?.trim().endsWith("n")) offsets.set(first + k, Number(entry.slice(0, 10)));
    }
    i += count + 1;
  }
  const trailer = pdf.slice(pdf.indexOf("trailer", startxref));
  const size = Number(/\/Size\s+(\d+)/.exec(trailer)?.[1]);
  const root = /\/Root\s+(\d+)\s+0\s+R/.exec(trailer)?.[1];
  const info = /\/Info\s+(\d+)\s+0\s+R/.exec(trailer)?.[1];
  if (!size || !root) throw new Error("PDF sin /Root o /Size.");
  return { startxref, offsets, size, root: Number(root), info: info ? Number(info) : null };
}

/** El diccionario «<< … >>» de un objeto. */
function objectDict(pdf: string, offsets: Map<number, number>, n: number) {
  const at = offsets.get(n);
  if (at === undefined) throw new Error(`Falta el objeto ${n}.`);
  const end = pdf.indexOf("endobj", at);
  const body = pdf.slice(pdf.indexOf("obj", at) + 3, end).trim();
  if (!body.startsWith("<<") || body.includes("stream")) throw new Error(`El objeto ${n} no es un diccionario.`);
  return body;
}

const addEntry = (dict: string, entry: string) => dict.replace(/>>\s*$/, `\n${entry}\n>>`);

/**
 * Firma el PDF. `reason` y `location` salen en el panel de firmas del lector.
 * Devuelve el PDF firmado; su SHA-256 cambia, pero la firma prueba que no se tocó después.
 */
export function signPdf(input: Buffer, signer: Signer, opts: { reason: string; location?: string; contact?: string; when?: Date }): Buffer {
  const pdf = input.toString("latin1");
  const { startxref, offsets, size, root, info } = readXref(pdf);
  const when = opts.when ?? new Date();

  const catalog = objectDict(pdf, offsets, root);
  const pagesRef = Number(/\/Pages\s+(\d+)\s+0\s+R/.exec(catalog)?.[1]);
  const pages = objectDict(pdf, offsets, pagesRef);
  const kids = [...(/\/Kids\s*\[([^\]]*)\]/.exec(pages)?.[1] ?? "").matchAll(/(\d+)\s+0\s+R/g)].map((m) => Number(m[1]));
  const lastPage = kids.at(-1);
  if (!lastPage) throw new Error("El PDF no tiene páginas.");
  const page = objectDict(pdf, offsets, lastPage);

  const sigN = size;
  const widgetN = size + 1;
  const newSize = size + 2;

  const sigDict =
    `<<\n/Type /Sig\n/Filter /Adobe.PPKLite\n/SubFilter /adbe.pkcs7.detached\n${BR_PLACEHOLDER}\n/Contents <${"0".repeat(SIG_BYTES * 2)}>\n` +
    `/Reason ${pdfString(opts.reason)}\n${opts.location ? `/Location ${pdfString(opts.location)}\n` : ""}${opts.contact ? `/ContactInfo ${pdfString(opts.contact)}\n` : ""}/Name ${pdfString(signer.name)}\n/M (${pdfDate(when)})\n>>`;
  const widget = `<<\n/Type /Annot\n/Subtype /Widget\n/FT /Sig\n/Rect [0 0 0 0]\n/V ${sigN} 0 R\n/T (Firma EL PROVEEDOR)\n/F 132\n/P ${lastPage} 0 R\n>>`;
  const pageNew = /\/Annots\s*\[/.test(page) ? page.replace(/\/Annots\s*\[/, `/Annots [${widgetN} 0 R `) : addEntry(page, `/Annots [${widgetN} 0 R]`);
  const catalogNew = /\/AcroForm/.test(catalog) ? catalog : addEntry(catalog, `/AcroForm << /Fields [${widgetN} 0 R] /SigFlags 3 >>`);

  let tail = pdf.endsWith("\n") ? "" : "\n";
  const base = pdf.length;
  const objs: [number, string][] = [
    [sigN, sigDict],
    [widgetN, widget],
    [lastPage, pageNew],
    [root, catalogNew],
  ];
  const newOffsets: [number, number][] = [];
  for (const [n, dict] of objs) {
    newOffsets.push([n, base + Buffer.byteLength(tail, "latin1")]);
    tail += `${n} 0 obj\n${dict}\nendobj\n`;
  }
  const xrefAt = base + Buffer.byteLength(tail, "latin1");
  newOffsets.sort((a, b) => a[0] - b[0]);
  let xref = "xref\n0 1\n0000000000 65535 f \n";
  for (const [n, off] of newOffsets) xref += `${n} 1\n${String(off).padStart(10, "0")} 00000 n \n`;
  tail += xref + `trailer\n<<\n/Size ${newSize}\n/Root ${root} 0 R\n${info ? `/Info ${info} 0 R\n` : ""}/Prev ${startxref}\n>>\nstartxref\n${xrefAt}\n%%EOF\n`;

  let out = pdf + tail;
  // ByteRange: todo el archivo menos el hueco de /Contents.
  const contentsAt = out.indexOf("/Contents <", base) + "/Contents ".length;
  const contentsEnd = out.indexOf(">", contentsAt) + 1;
  const range = [0, contentsAt, contentsEnd, out.length - contentsEnd];
  const brText = `/ByteRange [${range.join(" ")}]`.padEnd(BR_PLACEHOLDER.length, " ");
  if (brText.length > BR_PLACEHOLDER.length) throw new Error("ByteRange demasiado largo.");
  out = out.replace(BR_PLACEHOLDER, brText);

  const signed = out.slice(0, contentsAt) + out.slice(contentsEnd);
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(signed, "raw");
  p7.addCertificate(signer.cert);
  for (const c of signer.chain) p7.addCertificate(c);
  p7.addSigner({
    key: signer.key as forge.pki.rsa.PrivateKey,
    certificate: signer.cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: when as unknown as string },
    ],
  });
  p7.sign({ detached: true });
  const hex = forge.util.bytesToHex(forge.asn1.toDer(p7.toAsn1()).getBytes());
  if (hex.length > SIG_BYTES * 2) throw new Error("La firma no cabe en el espacio reservado.");
  out = out.slice(0, contentsAt) + "<" + hex.padEnd(SIG_BYTES * 2, "0") + ">" + out.slice(contentsEnd);
  return Buffer.from(out, "latin1");
}

/** Comprueba que la firma cubre todo el archivo y que su huella coincide (para pruebas y para la vista de evidencia). */
export function checkPdfSignature(buf: Buffer) {
  const pdf = buf.toString("latin1");
  const br = /\/ByteRange \[(\d+) (\d+) (\d+) (\d+)\s*\]/.exec(pdf);
  if (!br) return { ok: false as const, reason: "sin firma" };
  const [a, b, c, d] = br.slice(1).map(Number);
  const covered = a === 0 && c + d === buf.length;
  const contents = pdf.slice(b + 1, c - 1).replace(/0+$/, "");
  const p7 = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.hexToBytes(contents.length % 2 ? contents + "0" : contents))) as forge.pkcs7.PkcsSignedData & {
    rawCapture: { authenticatedAttributes?: forge.asn1.Asn1[] };
  };
  const attrs = p7.rawCapture.authenticatedAttributes ?? [];
  let digest: string | null = null;
  for (const attr of attrs) {
    const seq = attr.value as forge.asn1.Asn1[];
    if (forge.asn1.derToOid((seq[0].value as string)) === forge.pki.oids.messageDigest) digest = forge.util.bytesToHex(((seq[1].value as forge.asn1.Asn1[])[0].value as string));
  }
  const actual = createHash("sha256").update(Buffer.concat([buf.subarray(a, a + b), buf.subarray(c, c + d)])).digest("hex");
  return { ok: covered && digest === actual, covered, digestMatches: digest === actual, signer: p7.certificates[0]?.subject.getField("CN")?.value as string | undefined };
}
