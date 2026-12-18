import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/crypto";
import { checkStaleDomains, pruneChecks, runDueMonitors } from "@/lib/infra/runner";
import { billingTick } from "@/lib/billing/tick";
import { retryWebhooks } from "@/lib/dev/webhooks";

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
  await step("billing", () => billingTick(minute));
  await step("webhooks", () => retryWebhooks());
  if (minute === 7) await step("prune", () => pruneChecks());
  return NextResponse.json({ ok: true, ms: Date.now() - started, ...out });
}
