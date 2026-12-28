import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { api } from '../api.js';
import { todayStr, toDay, fmt } from '../dates.js';
import Gantt from './Gantt.jsx';
import TaskModal from './TaskModal.jsx';
import CategoryModal from './CategoryModal.jsx';
import ShareModal from './ShareModal.jsx';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export default function BoardView({ id, user }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [fatal, setFatal] = useState('');
  const [unit, setUnit] = useState('week');
  const [zoom, setZoom] = useState(1);
  const [todaySignal, setTodaySignal] = useState(0);
  const [modal, setModal] = useState(null); // {type:'task', task?} | 'cats' | 'share'
  const [selected, setSelected] = useState(() => new Set()); // task ids
  const pending = useRef(0);
  const version = useRef(0);

  const reload = useCallback(async () => {
    const v = version.current;
    try {
      const d = await api.board(id);
      if (v === version.current && pending.current === 0) setData(d);
    } catch (e) {
      if (/not found|permission/i.test(e.message)) setFatal('This board no longer exists or is no longer shared with you.');
    }
  }, [id]);

  useEffect(() => {
    reload();
    // Poll so changes from collaborators show up (tasks + gantt both render from this state).
    const t = setInterval(() => { if (!document.hidden && pending.current === 0) reload(); }, 5000);
    const vis = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [reload]);

  // Run a mutation with optional optimistic local update.
  const mutate = useCallback(async (optimistic, call) => {
    pending.current++;
    version.current++;
    setErr('');
    if (optimistic) setData((d) => d && optimistic(d));
    try { await call(); } catch (e) { setErr(e.message); }
    finally { pending.current--; version.current++; await reload(); }
  }, [reload]);

  const toggleSelect = useCallback((taskId) => setSelected((prev) => {
    const next = new Set(prev);
    if (!next.delete(taskId)) next.add(taskId);
    return next;
  }), []);
  useEffect(() => {
    if (modal) return;
    const h = (e) => { if (e.key === 'Escape') setSelected(new Set()); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [modal]);

  const zoomBy = useCallback((f) => setZoom((z) => clamp(+(z * f).toFixed(3), 0.3, 5)), []);

  const catById = useMemo(() => Object.fromEntries((data?.categories || []).map((c) => [c.id, c])), [data]);

  if (fatal) return <main className="page"><div className="error">{fatal}</div><a href="#/">← Back to boards</a></main>;
  if (!data) return <main className="page muted">Loading…</main>;

  const { board, tasks, categories, members, role } = data;
  const canEdit = role === 'owner' || role === 'editor';
  const isOwner = role === 'owner';

  const reorder = (ids) => mutate(
    (d) => ({ ...d, tasks: ids.map((i) => d.tasks.find((t) => t.id === i)) }),
    () => api.reorderTasks(id, ids),
  );
  const patchTask = (t, patch) => mutate(
    (d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, ...patch } : x)) }),
    () => api.updateTask(id, t.id, patch),
  );
  const toggleDone = (t) => patchTask(t, { status: t.status === 'done' ? 'todo' : 'done' });

  const skipWeekends = !!board.skip_weekends;
  const setSkipWeekends = (v) => mutate(
    (d) => ({ ...d, board: { ...d.board, skip_weekends: v ? 1 : 0 } }),
    () => api.updateSettings(id, { skip_weekends: v }),
  );

  // Derived from the current tasks, so ids deleted by someone else drop out.
  const selection = canEdit ? tasks.filter((t) => selected.has(t.id)) : [];
  const deleteSelected = () => {
    const ids = selection.map((t) => t.id);
    const n = ids.length;
    const names = selection.slice(0, 5).map((t) => `• ${t.title}`).join('\n') + (n > 5 ? `\n…and ${n - 5} more` : '');
    if (!confirm(`Permanently delete ${n} task${n === 1 ? '' : 's'}?\n\n${names}\n\n${n === 1 ? 'It' : 'They'} will be removed from the database. This cannot be undone.`)) return;
    setSelected(new Set());
    mutate((d) => ({ ...d, tasks: d.tasks.filter((t) => !ids.includes(t.id)) }), () => api.deleteTasks(id, ids));
  };

  const rename = async () => {
    const name = prompt('Rename board', board.name);
    if (name && name.trim()) mutate((d) => ({ ...d, board: { ...d.board, name: name.trim() } }), () => api.renameBoard(id, name.trim()));
  };

  const exportReport = async () => {
    try { await api.downloadReport(id); } catch (e) { setErr(e.message); }
  };

  const close = () => setModal(null);

  return (
    <div className="board">
      <div className="toolbar">
        <a href="#/" className="btn ghost">←</a>
        <h2 className="board-title" onClick={isOwner ? rename : undefined} title={isOwner ? 'Click to rename' : ''}>{board.name}</h2>
        {!isOwner && <span className="badge">{role}</span>}
        <div className="spacer" />
        <div className="seg-ctl" role="group" aria-label="Time scale">
          {['day', 'week', 'month'].map((u) => (
            <button key={u} className={unit === u ? 'on' : ''} onClick={() => setUnit(u)}>{u[0].toUpperCase() + u.slice(1)}s</button>
          ))}
        </div>
        <div className="seg-ctl" role="group" aria-label="Zoom">
          <button onClick={() => zoomBy(1 / 1.25)} title="Zoom out" disabled={zoom <= 0.3}>−</button>
          <button onClick={() => setZoom(1)} title="Reset zoom">{Math.round(zoom * 100)}%</button>
          <button onClick={() => zoomBy(1.25)} title="Zoom in" disabled={zoom >= 5}>+</button>
        </div>
        <button className="btn" onClick={() => setTodaySignal((s) => s + 1)}>Today</button>
        <button className="btn" onClick={() => setModal('cats')}>Categories</button>
        <button className="btn" onClick={() => setModal('share')}>Share{members.length ? ` (${members.length})` : ''}</button>
        <button className="btn" onClick={exportReport}>Export HTML</button>
        {canEdit && <button className="btn primary" onClick={() => setModal({ type: 'task' })}>+ Task</button>}
      </div>
      {err && <div className="error bar-error" onClick={() => setErr('')}>{err} ✕</div>}
      <div className="legend">
        {categories.map((c) => <span key={c.id} className="chip" style={{ '--c': c.color }}>{c.name}</span>)}
        <span className="muted hint">{canEdit && 'Tick tasks to select · '}Drag rows to reprioritise · drag bars to reschedule · Ctrl+scroll to zoom</span>
      </div>

      <Gantt
        tasks={tasks}
        catById={catById}
        canEdit={canEdit}
        skipWeekends={skipWeekends}
        onSkipWeekends={setSkipWeekends}
        selected={selected}
        onToggleSelect={toggleSelect}
        selectedCount={selection.length}
        onDeleteSelected={deleteSelected}
        unit={unit}
        zoom={zoom}
        onZoomBy={zoomBy}
        todaySignal={todaySignal}
        onReorder={reorder}
        onChange={patchTask}
        onOpen={(t) => setModal({ type: 'task', task: t })}
        onToggleDone={toggleDone}
      />

      {modal?.type === 'task' && (
        <TaskModal
          task={modal.task}
          categories={categories}
          canEdit={canEdit}
          skipWeekends={skipWeekends}
          defaults={{ start_date: tasks.length ? fmt(toDay(tasks[tasks.length - 1].end_date) + 1) : todayStr(), category_id: categories[0]?.id ?? null }}
          onClose={close}
          onSave={async (fields) => {
            await (modal.task ? api.updateTask(id, modal.task.id, fields) : api.createTask(id, fields));
            close(); reload();
          }}
          onDelete={modal.task && (async () => { await api.deleteTask(id, modal.task.id); close(); reload(); })}
        />
      )}
      {modal === 'cats' && (
        <CategoryModal boardId={id} categories={categories} tasks={tasks} canEdit={canEdit} onClose={close} onChanged={reload} />
      )}
      {modal === 'share' && (
        <ShareModal boardId={id} members={members} owner={board} isOwner={isOwner} me={user} onClose={close} onChanged={reload}
          onLeft={() => { location.hash = '#/'; }} />
      )}
    </div>
  );
}
