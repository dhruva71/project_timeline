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
export const startOfWeek = (n) => n - ((fromDay(n).getUTCDay() + 6) % 7); // Monday
export const startOfMonth = (n) => { const d = fromDay(n); return toDay(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`); };
export const nextMonth = (n) => { const d = fromDay(n); return Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / DAY); };
