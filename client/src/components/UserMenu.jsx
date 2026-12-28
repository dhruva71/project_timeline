import { useEffect, useRef, useState } from 'react';
import { DATE_FORMATS, formatDate } from '../dateFormat.js';
import { todayStr } from '../dates.js';

export default function UserMenu({ user, onDateFormat }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const click = (e) => { if (!ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', click);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('mousedown', click); window.removeEventListener('keydown', key); };
  }, [open]);

  return (
    <div className="user-menu" ref={ref}>
      <button type="button" className="btn ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{user.name} ▾</button>
      {open && (
        <div className="panel menu">
          <fieldset>
            <legend>Date format</legend>
            {DATE_FORMATS.map((f) => (
              <label key={f}>
                <input type="radio" name="date-format" checked={(user.dateFormat || 'auto') === f} onChange={() => onDateFormat(f)} />
                <span>{f === 'auto' ? 'Browser default' : f}</span>
                {f !== 'auto' && <span className="muted">{formatDate(todayStr(), f)}</span>}
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );
}
