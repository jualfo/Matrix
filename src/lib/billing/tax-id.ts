/** 40224032645 → 402-2403264-5; 401507404 → 4-01-50740-4. */
export function formatTaxId(id?: string | null) {
  const s = (id ?? "").replace(/\D/g, "");
  if (s.length === 11) return `${s.slice(0, 3)}-${s.slice(3, 10)}-${s.slice(10)}`;
  if (s.length === 9) return `${s.slice(0, 1)}-${s.slice(1, 3)}-${s.slice(3, 8)}-${s.slice(8)}`;
  return id ?? "";
}
