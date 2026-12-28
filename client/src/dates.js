// All date math uses UTC day numbers so DST can never shift a bar.
export const DAY = 86400000;
export const toDay = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / DAY);
export const fromDay = (n) => new Date(n * DAY);
export const fmt = (n) => fromDay(n).toISOString().slice(0, 10);
export const todayStr = () => {
  const d = new Date();
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; // local date
};
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtShort = (s) => { const d = fromDay(toDay(s)); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const isWeekend = (n) => [0, 6].includes(fromDay(n).getUTCDay());
// Moves off a weekend, forwards (step 1) or backwards (step -1).
export const toWeekday = (n, step = 1) => { while (isWeekend(n)) n += step; return n; };
// Days from s to e inclusive, optionally not counting weekends.
export const countDays = (s, e, skip) => {
  const total = e - s + 1;
  if (!skip) return total;
  let n = Math.floor(total / 7) * 5;
  for (let d = s + total - (total % 7); d <= e; d++) if (!isWeekend(d)) n++;
  return n;
};
// Last day of a task of n (>= 1) days starting at s; the inverse of countDays.
export const endDay = (s, n, skip) => {
  if (!skip) return s + n - 1;
  let d = toWeekday(s) + Math.floor((n - 1) / 5) * 7;
  for (let i = (n - 1) % 5; i > 0; i--) d = toWeekday(d + 1);
  return d;
};
export const startOfWeek = (n) => n - ((fromDay(n).getUTCDay() + 6) % 7); // Monday
export const startOfMonth = (n) => { const d = fromDay(n); return toDay(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`); };
export const nextMonth = (n) => { const d = fromDay(n); return Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / DAY); };
