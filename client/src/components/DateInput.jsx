import { useContext, useEffect, useRef, useState } from 'react';
import { DateFormatContext, formatDate, parseDate } from '../dateFormat.js';

// A date field in the user's preferred format. value and onChange use YYYY-MM-DD.
export default function DateInput({ value, min, onChange }) {
  const format = useContext(DateFormatContext);
  const [text, setText] = useState(() => (value ? formatDate(value, format) : ''));
  const input = useRef(null);
  const picker = useRef(null);

  // Follow outside changes (e.g. duration edits) without rewriting what is being typed.
  useEffect(() => {
    setText((t) => (value && parseDate(t, format) !== value ? formatDate(value, format) : t));
  }, [value, format]);

  // Block form submission while the text is not a usable date.
  useEffect(() => {
    if (format === 'auto') return;
    const iso = parseDate(text, format);
    input.current.setCustomValidity(
      !iso ? `Enter a date as ${format}` : min && iso < min ? `Date must be ${formatDate(min, format)} or later` : '',
    );
  }, [text, format, min]);

  if (format === 'auto')
    return <input type="date" required min={min} value={value} onChange={(e) => onChange(e.target.value)} />;

  return (
    <div className="date-input">
      <input
        ref={input} type="text" required value={text} placeholder={format} autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          const iso = parseDate(e.target.value, format);
          if (iso) onChange(iso);
        }}
        onBlur={() => { const iso = parseDate(text, format); if (iso) setText(formatDate(iso, format)); }}
      />
      <button type="button" className="btn" title="Open calendar" aria-label="Open calendar" onClick={() => picker.current.showPicker()}>▾</button>
      <input
        ref={picker} className="date-picker" type="date" tabIndex={-1} aria-hidden="true" min={min} value={value}
        onChange={(e) => { if (e.target.value) { setText(formatDate(e.target.value, format)); onChange(e.target.value); } }}
      />
    </div>
  );
}
