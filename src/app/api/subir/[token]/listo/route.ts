import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { raiseAlert } from "@/lib/alerts";
import { recordActivity } from "@/lib/activity";
import { sendMail } from "@/lib/mail";
import { brandedEmail } from "@/lib/mail/branded";
import { openRequestLink, uploadsFor } from "@/lib/files/requests";

/** El cliente avisa que terminó: se marca como recibida, se avisa a Julio y el cliente recibe la confirmación. */
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { closed, req: r } = await openRequestLink((await params).token);
  if (closed || !r) return NextResponse.json({ error: closed ?? "Enlace no válido" }, { status: 410 });
  const files = await uploadsFor([r.id]);
  if (!files.length) return NextResponse.json({ error: "Sube al menos un documento antes de terminar." }, { status: 400 });
  const d = db();
  await d.update(schema.fileRequests).set({ status: "completed", completedAt: new Date() }).where(eq(schema.fileRequests.id, r.id));
  const [p] = await d.select({ name: schema.projects.name, slug: schema.projects.slug }).from(schema.projects).where(eq(schema.projects.id, r.projectId)).limit(1);
  const missing = r.items.filter((it) => !files.some((f) => f.requestItem === it));
  const who = r.recipientName || r.recipientEmail || "El cliente";
  await recordActivity({ actorId: r.createdBy, verb: "file_request.completed", entityType: "file", projectId: r.projectId, summary: `${who} envió ${files.length} documento${files.length === 1 ? "" : "s"} para «${r.title}»` });
  await raiseAlert({
    severity: missing.length ? "warning" : "info",
    title: `${who} envió los documentos: ${r.title}`,
    body: `${files.length} archivo${files.length === 1 ? "" : "s"} en ${p?.name ?? "el proyecto"} › Archivos › ${r.folder}.${missing.length ? ` Faltan: ${missing.join(", ")}.` : ""}`,
    href: p ? `/proyectos/${p.slug}/archivos?origen=documentos&carpeta=${encodeURIComponent(r.folder)}` : "/proyectos",
    event: "files.received",
    dedupeKey: `files.received:${r.id}:${files.length}`,
  }).catch(() => {});
  if (r.recipientEmail) {
    await sendMail(r.createdBy, {
      to: r.recipientEmail,
      subject: `Recibimos tus documentos: ${r.title}`,
      ...(await brandedEmail({
        preheader: `Recibimos ${files.length} documento${files.length === 1 ? "" : "s"}. Gracias.`,
        eyebrow: "Documentos recibidos",
        illustration: "aceptado",
        title: "¡Gracias! Recibimos tus documentos",
        blocks: [
          { kind: "p", text: `${r.recipientName ? `Hola ${r.recipientName.split(" ")[0]}, r` : "R"}ecibimos los documentos de **${r.title}**. Los revisaremos y te avisaremos si hace falta algo más.` },
          { kind: "details", rows: files.slice(0, 15).map((f) => [f.requestItem || "Otro documento", f.name] as [string, string]) },
          ...(missing.length ? [{ kind: "note" as const, text: `Aún faltan: ${missing.join(", ")}. Puedes subirlos con el mismo enlace hasta que venza.` }] : []),
          { kind: "button", label: "Abrir el enlace de nuevo", href: `${env().APP_URL.replace(/\/$/, "")}/s/${(await params).token}` },
        ],
        signoff: "Gracias por tu ayuda.",
      })),
    }).catch((e) => console.error("[solicitud de documentos]", e));
  }
  return NextResponse.json({ ok: true, missing });
}
