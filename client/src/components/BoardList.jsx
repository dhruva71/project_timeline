import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useFormatDate } from '../dateFormat.js';

export default function BoardList() {
  const [boards, setBoards] = useState(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const formatDate = useFormatDate();

  const load = () => api.boards().then((r) => setBoards(r.boards)).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const { id } = await api.createBoard(name);
      location.hash = `#/board/${id}`;
    } catch (ex) { setErr(ex.message); }
  };

  const remove = async (b) => {
    if (!confirm(`Delete board "${b.name}" and all its tasks? This cannot be undone.`)) return;
    try { await api.deleteBoard(b.id); load(); } catch (ex) { setErr(ex.message); }
  };

  const mine = (boards || []).filter((b) => b.role === 'owner');
  const shared = (boards || []).filter((b) => b.role !== 'owner');

  const Card = ({ b }) => (
    <div className="panel board-card">
      <a href={`#/board/${b.id}`} className="board-link">
        <strong>{b.name}</strong>
        <dl className="board-dates">
          <div><dt>Start</dt><dd>{b.start_date ? formatDate(b.start_date) : '—'}</dd></div>
          <div><dt>End</dt><dd>{b.end_date ? formatDate(b.end_date) : '—'}</dd></div>
        </dl>
        <span className="muted">{b.task_count} task{b.task_count === 1 ? '' : 's'}</span>
        {b.role !== 'owner' && <span className="muted">by {b.owner_name} · {b.role}</span>}
      </a>
      {b.role === 'owner' && <button className="btn ghost danger" onClick={() => remove(b)} title="Delete board">✕</button>}
    </div>
  );

  return (
    <main className="page">
      <h2>Your boards</h2>
      <form className="row" onSubmit={create}>
        <input placeholder="New board name…" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        <button className="btn primary">Create board</button>
      </form>
      {err && <div className="error">{err}</div>}
      {!boards ? <p className="muted">Loading…</p> : (
        <>
          <div className="grid">{mine.map((b) => <Card key={b.id} b={b} />)}</div>
          {!mine.length && <p className="muted">No boards yet — create one above.</p>}
          {shared.length > 0 && (<><h2>Shared with you</h2><div className="grid">{shared.map((b) => <Card key={b.id} b={b} />)}</div></>)}
        </>
      )}
    </main>
  );
}
