import { useState } from 'react';
import Modal from './Modal.jsx';
import { api } from '../api.js';

export const PRESETS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#64748b'];

function ColorPicker({ value, onPick, onDraft, disabled }) {
  return (
    <div className="swatches">
      {PRESETS.map((c) => (
        <button key={c} type="button" disabled={disabled} className={`swatch${c === value ? ' on' : ''}`} style={{ background: c }} onClick={() => onPick(c)} aria-label={c} />
      ))}
      <input type="color" disabled={disabled} value={value} onChange={(e) => onDraft(e.target.value)} onBlur={(e) => onPick(e.target.value)} title="Custom colour" />
    </div>
  );
}

function Row({ cat, count, canEdit, run, boardId }) {
  const [name, setName] = useState(cat.name);
  const [color, setColor] = useState(cat.color);
  const commit = (patch) => run(() => api.updateCategory(boardId, cat.id, patch));
  return (
    <div className="cat-row">
      <span className="dot big" style={{ background: color }} />
      <input value={name} disabled={!canEdit} maxLength={60} onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() && name.trim() !== cat.name && commit({ name: name.trim() })} />
      <ColorPicker value={color} disabled={!canEdit} onDraft={setColor} onPick={(c) => { setColor(c); if (c !== cat.color) commit({ color: c }); }} />
      <span className="muted count">{count}</span>
      {canEdit && (
        <button className="btn ghost danger" title="Delete category" onClick={() =>
          confirm(`Delete "${cat.name}"? ${count} task(s) will become uncategorized.`) && run(() => api.deleteCategory(boardId, cat.id))}>✕</button>
      )}
    </div>
  );
}

export default function CategoryModal({ boardId, categories, tasks, canEdit, onClose, onChanged }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(PRESETS[categories.length % PRESETS.length]);
  const [err, setErr] = useState('');

  const run = async (fn) => {
    setErr('');
    try { await fn(); await onChanged(); } catch (e) { setErr(e.message); }
  };
  const add = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    run(async () => {
      await api.createCategory(boardId, { name: name.trim(), color });
      setName(''); setColor(PRESETS[(categories.length + 1) % PRESETS.length]);
    });
  };

  return (
    <Modal title="Categories" onClose={onClose} wide>
      <div className="cat-list">
        {categories.map((c) => (
          <Row key={`${c.id}:${c.name}:${c.color}`} cat={c} boardId={boardId} canEdit={canEdit} run={run}
            count={tasks.filter((t) => t.category_id === c.id).length} />
        ))}
        {!categories.length && <p className="muted">No categories yet.</p>}
      </div>
      {canEdit && (
        <form className="cat-row add" onSubmit={add}>
          <span className="dot big" style={{ background: color }} />
          <input placeholder="New category…" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          <ColorPicker value={color} onDraft={setColor} onPick={setColor} />
          <button className="btn primary">Add</button>
        </form>
      )}
      {err && <div className="error">{err}</div>}
    </Modal>
  );
}
