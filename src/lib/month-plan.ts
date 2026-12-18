export function monthPlan(date: string, spent: number, budget: number) {
  const [year, month, day] = date.split("-").map(Number);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { estimate: Math.round(spent * days / day * 100) / 100, remaining: budget - spent, days, day };
}
