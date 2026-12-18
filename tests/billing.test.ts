/* eslint-disable @typescript-eslint/no-explicit-any -- inspección del JSON del e-CF en pruebas */
import { describe, expect, it } from "vitest";
import forge from "node-forge";
import { P12Reader, Signature, Transformer, convertECF32ToRFCE, getCodeSixDigitfromSignature } from "dgii-ecf";
import { computeTotals, validTaxId } from "@/lib/billing/money";
import { buildEcf, dgiiDate, dgiiNow, encfFor } from "@/lib/billing/ecf-xml";

const svc = (unitPrice: number, quantity = 1, itbisRate = 18, discount = 0) => ({ description: "Desarrollo web", kind: "service" as const, quantity, unitPrice, discount, itbisRate });

describe("totales de factura", () => {
  it("ITBIS 18% sin retenciones", () => {
    const t = computeTotals([svc(1000, 2), svc(500, 1, 0)], { withholds: false, itbisPct: 100, isrPct: 10 });
    expect(t.gravado18).toBe(2000);
    expect(t.exento).toBe(500);
    expect(t.itbisTotal).toBe(360);
    expect(t.total).toBe(2860);
    expect(t.netToReceive).toBe(2860);
  });
  it("persona física con cliente agente de retención: 100% ITBIS y 10% ISR", () => {
    const t = computeTotals([svc(50000)], { withholds: true, itbisPct: 100, isrPct: 10 });
    expect(t.itbisTotal).toBe(9000);
    expect(t.total).toBe(59000);
    expect(t.itbisWithheld).toBe(9000);
    expect(t.isrWithheld).toBe(5000);
    expect(t.netToReceive).toBe(45000);
  });
  it("descuentos por línea", () => {
    const t = computeTotals([svc(100, 3, 18, 50)], { withholds: false, itbisPct: 0, isrPct: 0 });
    expect(t.subtotal).toBe(300);
    expect(t.gravadoTotal).toBe(250);
    expect(t.itbisTotal).toBe(45);
  });
});

describe("RNC y cédula", () => {
  it("valida dígito verificador", () => {
    expect(validTaxId("101000000")).toBe(false);
    expect(validTaxId("401506254")).toBe(true); // RNC de la DGII
    expect(validTaxId("130862346")).toBe(true);
    expect(validTaxId("00113918205")).toBe(true);
    expect(validTaxId("00113918204")).toBe(false);
  });
});

describe("e-CF", () => {
  it("formatos de fecha y e-NCF", () => {
    expect(dgiiDate("2026-12-18")).toBe("18-12-2026");
    expect(encfFor("31", 5)).toBe("E310000000005");
    expect(dgiiNow(new Date("2026-12-18T16:05:09Z"))).toBe("18-12-2026 12:05:09");
  });

  const base = {
    encf: "E310000000001",
    sequenceExpiresAt: "2028-12-31",
    issueDate: "2026-12-18",
    dueDate: "2027-01-02",
    currency: "DOP" as const,
    exchangeRate: 1,
    emitter: { rnc: "130862346", razonSocial: "JULIO A. JIMENEZ", direccion: "Santo Domingo" },
    buyer: { rnc: "401506254", name: "DIRECCION GENERAL DE IMPUESTOS INTERNOS" },
    signedAt: "18-12-2026 12:00:00",
  };

  it("arma el E31 con retenciones en el orden del XSD", () => {
    const { json } = buildEcf({ ...base, type: "31", lines: [svc(50000)], retentions: { withholds: true, itbisPct: 100, isrPct: 10 } });
    const e = json.ECF as Record<string, any>;
    expect(Object.keys(e)).toEqual(["Encabezado", "DetallesItems", "FechaHoraFirma"]);
    expect(Object.keys(e.Encabezado)).toEqual(["Version", "IdDoc", "Emisor", "Comprador", "Totales"]);
    expect(e.Encabezado.IdDoc.TipoPago).toBe(2);
    expect(e.Encabezado.IdDoc.FechaLimitePago).toBe("02-01-2027");
    expect(e.Encabezado.Totales).toMatchObject({ MontoGravadoTotal: 50000, ITBIS1: 18, TotalITBIS: 9000, MontoTotal: 59000, TotalITBISRetenido: 9000, TotalISRRetencion: 5000 });
    expect(Object.keys(e.DetallesItems.Item[0]).slice(0, 4)).toEqual(["NumeroLinea", "IndicadorFacturacion", "Retencion", "NombreItem"]);
    expect(e.DetallesItems.Item[0].IndicadorBienoServicio).toBe(2);
  });

  it("USD: totales en pesos y sección OtraMoneda", () => {
    const { json } = buildEcf({ ...base, type: "31", currency: "USD", exchangeRate: 60, lines: [svc(100)], retentions: { withholds: false, itbisPct: 0, isrPct: 0 } });
    const h = (json.ECF as Record<string, any>).Encabezado;
    expect(h.Totales.MontoTotal).toBe(7080);
    expect(h.OtraMoneda).toMatchObject({ TipoMoneda: "USD", TipoCambio: 60, MontoTotalOtraMoneda: 118 });
  });

  it("firma el XML con un certificado .p12 y genera el resumen RFCE del E32", () => {
    // Certificado autofirmado solo para la prueba.
    const keys = forge.pki.rsa.generateKeyPair(2048);
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = "01";
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date(Date.now() + 86400000 * 365);
    const attrs = [{ name: "commonName", value: "Matrix Test" }];
    cert.setSubject(attrs);
    cert.setIssuer(attrs);
    cert.sign(keys.privateKey, forge.md.sha256.create());
    const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], "clave", { algorithm: "3des" });
    const b64 = forge.util.encode64(forge.asn1.toDer(p12).getBytes());

    const certs = new P12Reader("clave").getKeyFromStringBase64(b64);
    expect(certs.key).toBeTruthy();

    const { json } = buildEcf({ ...base, type: "32", encf: "E320000000001", buyer: { name: "Consumidor final" }, dueDate: null, lines: [svc(1000)], retentions: { withholds: false, itbisPct: 0, isrPct: 0 } });
    const xml = new Transformer().json2xml(json);
    expect(xml).toContain("<eNCF>E320000000001</eNCF>");
    const signed = new Signature(certs.key!, certs.cert!).signXml(xml, "ECF");
    expect(signed).toContain("<SignatureValue>");
    expect(getCodeSixDigitfromSignature(signed)).toHaveLength(6);
    const rfce = convertECF32ToRFCE(signed);
    expect(rfce.xml).toContain("<RFCE");
    expect(rfce.securityCode).toHaveLength(6);
  }, 30_000);
});
