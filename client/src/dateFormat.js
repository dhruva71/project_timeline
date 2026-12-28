import { createContext, useContext } from 'react';
import { MONTHS, fmtShort } from './dates.js';

// 'auto' keeps the browser's own date field and shows dates elsewhere as "4 Jan 2027".
export const DATE_FORMATS = ['auto', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'D MMM YYYY'];

export const DateFormatContext = createContext('auto');

// iso is YYYY-MM-DD
export const formatDate = (iso, format) => {
  const [y, m, d] = iso.split('-');
  if (format === 'DD/MM/YYYY') return `${d}/${m}/${y}`;
  if (format === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  if (format === 'YYYY-MM-DD') return iso;
  return fmtShort(iso);
};

// Returns YYYY-MM-DD, or null if the text is not a real date in this format.
export const parseDate = (text, format) => {
  const t = text.trim();
  let y, m, d, x;
  if (format === 'YYYY-MM-DD') {
    if ((x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t))) [, y, m, d] = x;
  } else if (format === 'D MMM YYYY') {
    if ((x = /^(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s,-]+(\d{4})$/i.exec(t))) {
      [, d, , y] = x;
      m = MONTHS.findIndex((n) => n.toLowerCase() === x[2].toLowerCase()) + 1;
    }
  } else if ((x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t))) {
    [, d, m, y] = x;
    if (format === 'MM/DD/YYYY') [d, m] = [m, d];
  }
  if (!y) return null;
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const date = new Date(iso + 'T00:00:00Z');
  return !isNaN(date) && date.toISOString().slice(0, 10) === iso ? iso : null;
};

export const useFormatDate = () => {
  const format = useContext(DateFormatContext);
  return (iso) => formatDate(iso, format);
};
