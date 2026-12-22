"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Download, Link2, Mail, Pencil, Send, Trash2, XCircle } from "lucide-react";
import { deleteLegalDraft, sendLegalDocument, voidLegalDocument } from "@/lib/actions/legal";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input } from "@/components/ui/input";
import { FormError } from "@/components/ui/form-error";
import { ConfirmDelete } from "@/components/ui/confirm-delete";

type Props = {
  id: string;
  status: "draft" | "sent" | "signed" | "void";
  signerName: string;
  signerEmail: string;
  signerPhone: string;
  blanks: boolean;
};

/** Enviar a aceptar (correo y enlace para WhatsApp), editar, anular, descargar. */
export function LegalActions({ id, status, signerName, signerEmail, signerPhone, blanks }: Props) {
  const router = useRouter();
  const [name, setName] = useState(signerName);
  const [email, setEmail] = useState(signerEmail);
  const [phone, setPhone] = useState(signerPhone);
  const [days, setDays] = useState("7");
  const [byMail, setByMail] = useState(true);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"void" | "delete" | null>(null);
  const [pending, start] = useTransition();
  const open = status === "draft" || status === "sent";

  const send = () => {
    setError(null);
    setNote(null);
    start(async () => {
      const res = await sendLegalDocument({ id, signerName: name, signerEmail: email, signerPhone: phone || undefined, days: Number(days) || 7, sendEmail: byMail });
      if (res?.link) setLink(res.link);
      if (res?.error) setError(res.error);
      else setNote(byMail ? `Enviado a ${email}. También puedes compartir el enlace por WhatsApp.` : "Enlace listo. Compártelo por WhatsApp o como prefieras.");
      router.refresh();
    });
  };
  const wa = link ? `https://wa.me/${phone.replace(/\D/g, "").replace(/^(\d{10})$/, "1$1")}?text=${encodeURIComponent(`Hola ${name.split(" ")[0]}, aquí está el contrato para revisarlo y aceptarlo: ${link}\nAl aceptarlo te llegará un código a ${email}.`)}` : null;

  return (
    <div className="grid gap-[var(--space-4)]">
      <Card>
        <CardContent className="grid gap-2 p-[var(--space-4)]">
          <div className="flex flex-wrap gap-2">
            {status === "draft" && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/legal/${id}/editar`}>
                  <Pencil className="size-4" /> Editar
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <a href={`/api/legal/${id}/pdf?descargar=1`}>
                <Download className="size-4" /> {status === "signed" ? "PDF aceptado" : "Descargar PDF"}
              </a>
            </Button>
            {status === "draft" && (
              <Button variant="ghost" size="sm" onClick={() => setConfirm("delete")}>
                <Trash2 className="size-4" /> Borrar
              </Button>
            )}
            {status === "sent" && (
              <Button variant="ghost" size="sm" onClick={() => setConfirm("void")}>
                <XCircle className="size-4" /> Anular
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {open && (
        <Card>
          <CardContent className="grid gap-[var(--space-3)] p-[var(--space-4)]">
            <h2 className="text-sm font-semibold">{status === "sent" ? "Reenviar o crear un enlace nuevo" : "Enviar a aceptar"}</h2>
            <p className="text-xs text-[var(--text-secondary)]">El contrato se congela en PDF con su huella SHA-256. El cliente abre el enlace, pide un código a este correo y pulsa «Acepto el contrato».{status === "sent" ? " Un enlace nuevo anula el anterior." : ""}</p>
            <Field label="Quién acepta">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Correo (aquí llega el código)">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <div className="grid grid-cols-[1fr_6rem] gap-[var(--space-3)]">
              <Field label="WhatsApp (opcional)">
                <Input inputMode="tel" value={phone} placeholder="809-000-0000" onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label="Vence en días">
                <Input type="number" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} />
              </Field>
            </div>
            <Checkbox checked={byMail} onChange={(e) => setByMail(e.target.checked)}>
              Enviarle el enlace por correo
            </Checkbox>
            {blanks && <FormError>El contrato tiene espacios en blanco. Edítalo antes de enviarlo.</FormError>}
            {error && <FormError>{error}</FormError>}
            {note && <p className="text-sm text-[var(--text-secondary)]">{note}</p>}
            <Button loading={pending} disabled={blanks} onClick={send}>
              {byMail ? <Mail className="size-4" /> : <Link2 className="size-4" />} {byMail ? "Enviar a aceptar" : "Crear enlace"}
            </Button>
            {link && (
              <div className="grid gap-2 rounded-[var(--radius-control)] border border-border p-3">
                <code className="break-all text-xs">{link}</code>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(link).then(() => setNote("Enlace copiado."))}>
                    <Copy className="size-4" /> Copiar enlace
                  </Button>
                  {wa && (
                    <Button asChild size="sm" variant="outline">
                      <a href={wa} target="_blank" rel="noreferrer">
                        <Send className="size-4" /> Compartir por WhatsApp
                      </a>
                    </Button>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">Por seguridad, el enlace solo se muestra ahora. Si lo pierdes, crea uno nuevo.</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <ConfirmDelete
        open={confirm !== null}
        title={confirm === "void" ? "¿Anular este documento?" : "¿Borrar este borrador?"}
        detail={confirm === "void" ? "El enlace deja de funcionar y el documento queda anulado con su bitácora. No se puede deshacer." : "Se borra para siempre."}
        onClose={() => setConfirm(null)}
        onConfirm={() =>
          start(async () => {
            const res = confirm === "void" ? await voidLegalDocument(id) : await deleteLegalDraft(id);
            setConfirm(null);
            if (res?.error) setError(res.error);
            else if (confirm === "delete") router.push("/legal");
            else router.refresh();
          })
        }
      />
    </div>
  );
}
