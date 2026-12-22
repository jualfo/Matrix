import PDFDocument from "pdfkit";
import forge from "node-forge";
import { expect, it } from "vitest";
import { checkPdfSignature, signPdf, signerFromP12 } from "@/lib/legal/sign-pdf";

async function samplePdf() {
  const doc = new PDFDocument({ size: "LETTER" });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((r) => doc.on("end", () => r(Buffer.concat(chunks))));
  doc.text("Contrato de prueba");
  doc.addPage().text("Segunda página");
  doc.end();
  return done;
}

function testP12() {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  const attrs = [{ name: "commonName", value: "Julio Prueba" }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], "clave", { algorithm: "3des" });
  return forge.util.encode64(forge.asn1.toDer(p12).getBytes());
}

it("firma un PDF de pdfkit y la firma cubre todo el archivo", async () => {
  const signer = signerFromP12(testP12(), "clave");
  expect(signer.name).toBe("Julio Prueba");
  const signed = signPdf(await samplePdf(), signer, { reason: "Firma de EL PROVEEDOR", location: "Santo Domingo", when: new Date("2026-12-22T15:00:00Z") });
  const check = checkPdfSignature(signed);
  expect(check).toMatchObject({ ok: true, covered: true, digestMatches: true, signer: "Julio Prueba" });
  // Cambiar un byte del contenido rompe la huella.
  const tampered = Buffer.from(signed);
  const at = tampered.indexOf("Contrato");
  if (at > 0) tampered[at] = 0x63;
  const i = tampered.indexOf("/Producer");
  tampered[i + 2] = tampered[i + 2] === 0x72 ? 0x52 : 0x72;
  expect(checkPdfSignature(tampered).digestMatches).toBe(false);
}, 30_000);
