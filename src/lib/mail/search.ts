export type MailFilters = { de?: string; para?: string; asunto?: string; desde?: string; hasta?: string; noleidos?: string };

export function mailFilters(raw: MailFilters): MailFilters {
  const term = (s?: string) => typeof s === "string" ? s.trim().slice(0, 250) || undefined : undefined;
  const date = (s?: string) => s && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s) ? s : undefined;
  return { de: term(raw.de), para: term(raw.para), asunto: term(raw.asunto), desde: date(raw.desde), hasta: date(raw.hasta), noleidos: raw.noleidos === "1" ? "1" : undefined };
}

function nextDay(date: string) {
  return new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
}

export function gmailFilters(f: MailFilters = {}) {
  const quote = (value: string) => '"' + value.replace(/["\\]/g, " ") + '"';
  return [f.de && "from:" + quote(f.de), f.para && "to:" + quote(f.para), f.asunto && "subject:" + quote(f.asunto),
    f.desde && "after:" + f.desde.replaceAll("-", "/"), f.hasta && "before:" + nextDay(f.hasta).replaceAll("-", "/")].filter(Boolean).join(" ");
}

export function imapFilters(f: MailFilters = {}) {
  const criteria: Record<string, string | Date> = {};
  if (f.de) criteria.from = f.de;
  if (f.para) criteria.to = f.para;
  if (f.asunto) criteria.subject = f.asunto;
  if (f.desde) criteria.since = new Date(f.desde);
  if (f.hasta) criteria.before = new Date(nextDay(f.hasta));
  return criteria;
}
