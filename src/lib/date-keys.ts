/** UTC calendar date as YYYY-MM-DD */
export function utcTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysUTC(dateKey: string, delta: number): string {
  const d = new Date(`${dateKey}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function enumerateDateKeysInclusive(from: string, to: string): string[] {
  const out: string[] = [];
  let cur = from;
  for (;;) {
    out.push(cur);
    if (cur === to) break;
    cur = addDaysUTC(cur, 1);
  }
  return out;
}
