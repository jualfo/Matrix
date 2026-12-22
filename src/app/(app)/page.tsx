import Link from "next/link";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, ChevronRight, CircleDot, CreditCard, FolderKanban, Landmark, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { todayLocal } from "@/lib/dates";
import { entryFormOptions } from "@/lib/finance/data";
import { homeData, scopeOf, type HomeData } from "@/lib/home";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { QuickActions } from "@/components/home/quick-actions";
import { ScopeSwitch } from "@/components/home/scope-switch";
import { cn } from "@/lib/utils";

export const metadata = { title: "Inicio" };

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Santo_Domingo" }));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

const rd = (n: number, cur: "DOP" | "USD" = "DOP") =>
  new Intl.NumberFormat("es-DO", { style: "currency", currency: cur, maximumFractionDigits: Math.abs(n) >= 100_000 ? 0 : 2 }).format(n);
const shortDate = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-DO", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "") : "");
const STATUS = { todo: "Por hacer", doing: "En curso", review: "En revisión", done: "Hecha" } as const;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const { user } = await requireUser();
  const scope = scopeOf((await searchParams).vista);
  const today = todayLocal();
  const [data, entry] = await Promise.all([homeData(today, scope), entryFormOptions()]);
  const monthName = new Date(`${today}T12:00:00Z`).toLocaleDateString("es-DO", { month: "long", timeZone: "UTC" });

  return (
    <div className="grid min-w-0 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground first-letter:uppercase">
            {new Date().toLocaleDateString("es-DO", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Santo_Domingo" })}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {greeting()}, {user.name.split(" ")[0]}
          </h1>
        </div>
        <ScopeSwitch value={scope} />
      </header>

      <QuickActions entry={{ ...entry, today }} projects={data.projectOptions} scope={scope === "casa" ? "personal" : "business"} />

      <section aria-label={`Dinero de ${monthName}`} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric
          label={`Ingresos de ${monthName}`}
          icon={TrendingUp}
          value={data.month.income}
          delta={data.month.incomeDelta}
          good="up"
          note={`Mes pasado a esta fecha: ${rd(data.month.prevIncome)}`}
          href="/finanzas/movimientos?tipo=income"
        />
        <Metric
          label={`Egresos de ${monthName}`}
          icon={TrendingDown}
          value={data.month.expense}
          delta={data.month.expenseDelta}
          good="down"
          note={data.month.topCats[0] ? `Más gasto: ${data.month.topCats[0].name}` : `Mes pasado a esta fecha: ${rd(data.month.prevExpense)}`}
          href="/finanzas/movimientos?tipo=expense"
        />
        <Metric
          label="Te queda este mes"
          icon={data.month.net >= 0 ? ArrowUpRight : ArrowDownRight}
          value={data.month.net}
          tone={data.month.net >= 0 ? "good" : "bad"}
          note={data.month.income > 0 ? `${Math.round((data.month.net / data.month.income) * 100)} % de lo que entró` : "Aún no entra dinero este mes"}
          href="/finanzas/reporte"
        />
        <Metric
          label="Disponible en cuentas"
          icon={Landmark}
          value={data.cash.available}
          note={
            [data.cash.availableUsd ? `+ ${rd(data.cash.availableUsd, "USD")}` : null, data.cash.debt ? `Tarjetas: debes ${rd(data.cash.debt)}` : null].filter(Boolean).join(" · ") ||
            "Sin deudas de tarjeta"
          }
          href="/finanzas/cuentas"
        />
      </section>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] lg:items-start">
        <Pending data={data} />
        <div className="grid min-w-0 gap-4">
          {scope !== "casa" && <Receivable data={data} />}
          <Accounts data={data} />
          {data.month.topCats.length > 0 && <Categories data={data} />}
        </div>
      </div>
    </div>
  );
}

function Metric({
  label,
  icon: Icon,
  value,
  delta,
  good,
  tone,
  note,
  href,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  value: number;
  delta?: number | null;
  good?: "up" | "down";
  tone?: "good" | "bad";
  note: string;
  href: string;
}) {
  const better = delta == null || delta === 0 ? null : good === "up" ? delta > 0 : delta < 0;
  return (
    <Link href={href} className="group grid min-w-0 gap-2 rounded-2xl border border-border bg-card p-4 transition hover:border-brand/40">
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <span className="truncate text-xs first-letter:uppercase">{label}</span>
        <Icon className="size-4 shrink-0" />
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={cn("text-[22px] font-semibold tabular-nums tracking-tight sm:text-2xl", tone === "bad" && "text-destructive", tone === "good" && "text-success")}>
          <AnimatedCounter value={Math.abs(value)} decimals={Math.abs(value) >= 100_000 ? 0 : 2} prefix={value < 0 ? "−RD$" : "RD$"} locale="es-DO" animateOnView />
        </span>
        {delta != null && (
          <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums", better === null ? "bg-muted text-muted-foreground" : better ? "bg-success/12 text-success" : "bg-destructive/12 text-destructive")}>
            {delta > 0 ? "+" : ""}
            {delta} %
          </span>
        )}
      </div>
      <p className="truncate text-[11px] text-muted-foreground">{note}</p>
    </Link>
  );
}

function Panel({ title, icon: Icon, action, children, className }: { title: string; icon: React.ComponentType<{ className?: string }>; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-border bg-card", className)}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="flex min-w-0 items-center gap-2 text-[13px] font-semibold">
          <Icon className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{title}</span>
        </h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function Pending({ data }: { data: HomeData }) {
  const withWork = data.projects.filter((p) => p.open > 0);
  const idle = data.projects.filter((p) => p.open === 0);
  return (
    <Panel
      title="Pendiente por proyecto"
      icon={FolderKanban}
      action={
        <span className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
          <span className="tabular-nums">{data.openTasks} abiertas</span>
          {data.overdueTasks > 0 && <span className="rounded-full bg-destructive/12 px-1.5 py-0.5 font-medium tabular-nums text-destructive">{data.overdueTasks} vencidas</span>}
        </span>
      }
    >
      {withWork.length === 0 ? (
        <div className="grid place-items-center gap-1 px-4 py-10 text-center">
          <CircleDot className="size-5 text-success" />
          <p className="text-sm font-medium">Nada pendiente</p>
          <p className="text-xs text-muted-foreground">Los proyectos activos no tienen tareas abiertas.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {withWork.map((p) => (
            <li key={p.id} className="px-4 py-3">
              <Link href={`/proyectos/${p.slug}/tareas`} className="group flex items-center gap-2.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg font-mono text-[10px] font-bold text-white" style={{ background: p.color }}>
                  {p.key.slice(0, 3)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium group-hover:underline">{p.name}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground">
                  {p.overdue > 0 && <span className="rounded-full bg-destructive/12 px-1.5 py-0.5 font-medium text-destructive">{p.overdue} vencidas</span>}
                  {p.doing > 0 && <span className="hidden rounded-full bg-muted px-1.5 py-0.5 sm:inline">{p.doing} en curso</span>}
                  <span>{p.open} abiertas</span>
                  <ChevronRight className="size-3.5" />
                </span>
              </Link>
              <ul className="mt-2 grid gap-1 pl-[38px]">
                {p.next.map((t) => (
                  <li key={t.id}>
                    <Link href={`/proyectos/${p.slug}/tareas?t=${t.id}`} className="flex items-center gap-2 rounded-md py-1 text-[13px] hover:text-foreground">
                      <span className={cn("size-1.5 shrink-0 rounded-full", t.late ? "bg-destructive" : t.status === "doing" || t.status === "review" ? "bg-brand" : "bg-muted-foreground/40")} />
                      <span className="min-w-0 flex-1 truncate text-foreground/90">{t.title}</span>
                      <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:inline">{STATUS[t.status]}</span>
                      {t.dueDate && <span className={cn("shrink-0 text-[11px] tabular-nums", t.late ? "font-medium text-destructive" : "text-muted-foreground")}>{shortDate(t.dueDate)}</span>}
                    </Link>
                  </li>
                ))}
                {p.open > p.next.length && <li className="text-[11px] text-muted-foreground">y {p.open - p.next.length} más</li>}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {idle.length > 0 && (
        <p className="border-t border-border px-4 py-2.5 text-[11px] text-muted-foreground">
          Al día: {idle.map((p) => p.name).join(", ")}
        </p>
      )}
    </Panel>
  );
}

function Receivable({ data }: { data: HomeData }) {
  const r = data.receivable;
  return (
    <Panel title="Por cobrar" icon={Wallet} action={<Link href="/facturacion/estudio" className="shrink-0 text-[11px] text-muted-foreground hover:text-foreground">Estudio</Link>}>
      <div className="grid grid-cols-2 gap-px border-b border-border bg-border">
        <div className="bg-card px-4 py-3">
          <p className="text-[11px] text-muted-foreground">Total pendiente</p>
          <p className="text-lg font-semibold tabular-nums">{rd(r.total)}</p>
        </div>
        <div className="bg-card px-4 py-3">
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
            {r.overdue > 0 && <AlertTriangle className="size-3 text-destructive" />} Vencido
          </p>
          <p className={cn("text-lg font-semibold tabular-nums", r.overdue > 0 && "text-destructive")}>{rd(r.overdue)}</p>
        </div>
      </div>
      {r.rows.length ? (
        <ul className="divide-y divide-border">
          {r.rows.map((x) => (
            <li key={x.id}>
              <Link href={`/facturacion/estudio?doc=${x.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent/40">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{x.client}</span>
                  <span className="block truncate font-mono text-[11px] text-muted-foreground">{x.number}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[13px] tabular-nums">{rd(x.due)}</span>
                  <span className={cn("block text-[11px]", x.late ? "text-destructive" : "text-muted-foreground")}>
                    {x.late ? `${x.days} ${x.days === 1 ? "día" : "días"} vencida` : x.dueDate ? `Vence ${shortDate(x.dueDate)}` : "Al recibir"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-6 text-center text-xs text-muted-foreground">No hay facturas pendientes de cobro.</p>
      )}
      {r.count > r.rows.length && <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">y {r.count - r.rows.length} facturas más</p>}
    </Panel>
  );
}

function Accounts({ data }: { data: HomeData }) {
  const c = data.cash;
  return (
    <Panel title="Cuentas" icon={CreditCard} action={<Link href="/finanzas/cuentas" className="shrink-0 text-[11px] text-muted-foreground hover:text-foreground">Ver todas</Link>}>
      {c.accounts.length ? (
        <ul className="divide-y divide-border">
          {c.accounts.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: a.color }} />
              <span className="min-w-0 flex-1 truncate text-[13px]">{a.name}</span>
              <span className="shrink-0 text-[13px] tabular-nums">{rd(a.balance, a.currency as "DOP" | "USD")}</span>
            </li>
          ))}
          {(c.debt > 0 || c.debtUsd > 0) && (
            <li className="flex items-center gap-3 px-4 py-2.5 text-destructive">
              <CreditCard className="size-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-[13px]">Deuda de tarjetas</span>
              <span className="shrink-0 text-[13px] tabular-nums">{[c.debt ? rd(c.debt) : null, c.debtUsd ? rd(c.debtUsd, "USD") : null].filter(Boolean).join(" + ")}</span>
            </li>
          )}
        </ul>
      ) : (
        <p className="px-4 py-6 text-center text-xs text-muted-foreground">
          Añade tus cuentas en <Link href="/finanzas/cuentas" className="underline">Finanzas</Link> para ver tus saldos.
        </p>
      )}
    </Panel>
  );
}

function Categories({ data }: { data: HomeData }) {
  const max = Math.max(...data.month.topCats.map((c) => c.amount), 1);
  return (
    <Panel title="En qué se va el dinero" icon={TrendingDown}>
      <ul className="grid gap-2.5 px-4 py-3">
        {data.month.topCats.map((c) => (
          <li key={c.name} className="grid gap-1">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="truncate">{c.name}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{rd(c.amount)}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(4, (c.amount / max) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
