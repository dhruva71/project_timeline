import { useState } from 'react';
import Modal from './Modal.jsx';
import { toDay, fmt, countDays, endDay, toWeekday } from '../dates.js';

export default function TaskModal({ task, categories, canEdit, skipWeekends, defaults, onClose, onSave, onDelete }) {
  const week = skipWeekends ? 5 : 7;
  const span = (start, end) => countDays(toDay(start), toDay(end), skipWeekends);
  const endFor = (start, days) => fmt(endDay(toDay(start), days, skipWeekends));
  const [f, setF] = useState(() => task ? { ...task } : {
    title: '', description: '', status: 'todo', category_id: defaults.category_id,
    start_date: skipWeekends ? fmt(toWeekday(toDay(defaults.start_date))) : defaults.start_date,
    end_date: endFor(defaults.start_date, week),
  });
  // Duration is inclusive: start == end is 1 day. Shown in weeks when it is a whole number of weeks.
  const [dur, setDur] = useState(() => {
    const days = span(f.start_date, f.end_date);
    return days > 0 && days % week === 0 ? { n: String(days / week), unit: 'weeks' } : { n: String(days), unit: 'days' };
  });
  const durDays = (d) => Number(d.n) * (d.unit === 'weeks' ? week : 1);
  const validDur = (d) => /^\d+$/.test(d.n) && Number(d.n) >= 1;
  const changeDur = (d) => {
    setDur(d);
    if (validDur(d) && f.start_date) set('end_date', endFor(f.start_date, durDays(d)));
  };
  const changeStart = (v) => {
    set('start_date', v);
    if (v && validDur(dur)) set('end_date', endFor(v, durDays(dur))); // keep duration
  };
  const changeEnd = (v) => {
    set('end_date', v);
    if (!v || !f.start_date || v < f.start_date) return;
    const days = span(f.start_date, v);
    setDur(dur.unit === 'weeks' && days > 0 && days % week === 0 ? { n: String(days / week), unit: 'weeks' } : { n: String(days), unit: 'days' });
  };
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const run = async (fn) => {
    setBusy(true); setErr('');
    try { await fn(); } catch (e) { setErr(e.message); setBusy(false); }
  };
  const submit = (e) => {
    e.preventDefault();
    if (f.end_date < f.start_date) return setErr('End date cannot be before start date');
    run(() => onSave({
      title: f.title, description: f.description, status: f.status,
      category_id: f.category_id, start_date: f.start_date, end_date: f.end_date,
    }));
  };

  return (
    <Modal title={task ? (canEdit ? 'Edit task' : 'Task') : 'New task'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <fieldset disabled={!canEdit || busy}>
          <label>Title<input required autoFocus maxLength={200} value={f.title} onChange={(e) => set('title', e.target.value)} /></label>
          <label>Description<textarea rows={3} maxLength={5000} value={f.description} onChange={(e) => set('description', e.target.value)} /></label>
          <div className="row2">
            <label>Category
              <select value={f.category_id ?? ''} onChange={(e) => set('category_id', e.target.value ? Number(e.target.value) : null)}>
                <option value="">Uncategorized</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>Status
              <select value={f.status} onChange={(e) => set('status', e.target.value)}>
                <option value="todo">To do</option>
                <option value="in_progress">In progress</option>
                <option value="done">Done</option>
              </select>
            </label>
          </div>
          <div className="row3">
            <label>Start<input type="date" required value={f.start_date} onChange={(e) => changeStart(e.target.value)} /></label>
            <label>{skipWeekends ? 'Working time' : 'Duration'}
              <div className="dur">
                <input type="number" min={skipWeekends ? 0 : 1} step={1} required value={dur.n} onChange={(e) => changeDur({ ...dur, n: e.target.value })} />
                <select value={dur.unit} onChange={(e) => {
                  // keep the same length of time; just re-express it in the new unit
                  const days = validDur(dur) ? durDays(dur) : 1;
                  const unit = e.target.value;
                  setDur({ unit, n: String(unit === 'weeks' ? Math.max(1, Math.round(days / week)) : days) });
                  if (unit === 'weeks') changeDur({ unit, n: String(Math.max(1, Math.round(days / week))) });
                }}>
                  <option value="days">days</option>
                  <option value="weeks">weeks</option>
                </select>
              </div>
            </label>
            <label>End<input type="date" required min={f.start_date} value={f.end_date} onChange={(e) => changeEnd(e.target.value)} /></label>
          </div>
        </fieldset>
        {err && <div className="error">{err}</div>}
        <div className="actions">
          {task && canEdit && onDelete && (
            <button type="button" className="btn danger" disabled={busy} onClick={() => confirm('Delete this task?') && run(onDelete)}>Delete</button>
          )}
          <div className="spacer" />
          <button type="button" className="btn" onClick={onClose}>{canEdit ? 'Cancel' : 'Close'}</button>
          {canEdit && <button className="btn primary" disabled={busy}>Save</button>}
        </div>
      </form>
    </Modal>
  );
}
