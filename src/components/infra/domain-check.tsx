"use client";
import { DomainVerify, type DnsRecord } from "@/components/arc/blocks/domain-verify/domain-verify";
import { domainCertificate, verifyDomainRecords } from "@/lib/actions/domain-verify";

/** Verificación DNS + SSL del dominio contra el servidor donde vive (Domain verify de Arc con DNS real). */
export function DomainCheck({ domain, serverName, serverIp, subdomain }: { domain: string; serverName: string; serverIp: string; subdomain: boolean }) {
  const records: DnsRecord[] = [
    { id: "root", type: "A", name: "@", value: serverIp, purpose: `Lleva ${domain} a ${serverName}` },
    ...(subdomain ? [] : [{ id: "www", type: "CNAME" as const, name: "www", value: domain, purpose: `www.${domain} va al mismo sitio` }]),
  ];
  return (
    <DomainVerify
      defaultDomain={domain}
      provider={null}
      autoPlay={false}
      pollInterval={6000}
      getRecords={async () => records}
      verify={(d, recs) => verifyDomainRecords(d, recs.map(({ id, type, name, value }) => ({ id, type, name, value })))}
      issueCertificate={(d) => domainCertificate(d)}
    />
  );
}
