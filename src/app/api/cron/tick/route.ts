import { deliverDue } from "@/lib/mail/outbox";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/crypto";
import { checkStaleDomains, pruneChecks, runDueMonitors } from "@/lib/infra/runner";
import { billingTick } from "@/lib/billing/tick";
import { fxTick } from "@/lib/billing/fx";
import { payablesTick } from "@/lib/finance/payables";
import { retryWebhooks } from "@/lib/dev/webhooks";
import { rncSyncInfo, syncRnc } from "@/lib/dgii/rnc";
import { checkMarketAlerts } from "@/lib/market/alerts";

/**
 * Tareas periódicas de Matrix. Llamar cada minuto desde el cron del servidor:
 *   * * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:3100/api/cron/tick > /dev/null
 */
export async function POST(req: NextRequest) {
  return run(req);
}
export async function GET(req: NextRequest) {
  return run(req);
}

async function run(req: NextRequest) {
  const secret = env().CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new NextResponse("No autorizado", { status: 401 });
  const started = Date.now();
  const minute = new Date().getUTCMinutes();
  const out: Record<string, unknown> = {};
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try {
      out[name] = await fn();
    } catch (err) {
      out[name] = { error: err instanceof Error ? err.message : String(err) };
      console.error(`[cron] ${name}`, err);
    }
  };
  await step("monitors", () => runDueMonitors());
  if (minute % 10 === 0) await step("domains", () => checkStaleDomains());
  await step("mail", deliverDue);
  await step("billing", () => billingTick(minute));
  // Tasa del dólar del Banco Central: una vez por hora en horario laborable hasta tener la de hoy.
  if (minute === 41) await step("fx", () => fxTick());
  // 7:13 a. m. en Santo Domingo: cuotas de gastos recurrentes y aviso de pagos vencidos o por vencer.
  if (minute === 13 && new Date().getUTCHours() === 11) await step("payables", () => payablesTick());
  await step("webhooks", () => retryWebhooks());
  if (minute === 7) await step("prune", () => pruneChecks());
  if (minute % 5 === 2) await step("market_alerts", () => checkMarketAlerts());
  // Padrón de la DGII: una vez al día a las 4:23 (hora RD) comprueba si cambió; se ejecuta sin bloquear el cron.
  if (minute === 23 && new Date().getUTCHours() === 8) await step("dgii_rnc", async () => {
    const info = await rncSyncInfo();
    if (info && Date.now() - Date.parse(info.at) < 20 * 3600_000) return;
    void syncRnc().catch((e) => console.error("[dgii_rnc]", e));
  });
  return NextResponse.json({ ok: true, ms: Date.now() - started, ...out });
}
