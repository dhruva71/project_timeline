import { useRef, useState, useLayoutEffect, useEffect, useMemo } from 'react';
import { useFormatDate } from '../dateFormat.js';
import { toDay, fromDay, fmt, todayStr, MONTHS, startOfWeek, startOfMonth, nextMonth, isWeekend, toWeekday, countDays, endDay } from '../dates.js';

export const LEFT = 300;
const ROW = 60;
export const BASE_PX = { day: 36, week: 12, month: 4 }; // px per day at zoom 1

function buildTiers(lo, hi, unit) {
  const month = (a, b) => {
    const out = [];
    for (let m = startOfMonth(a); m <= b; m = nextMonth(m)) {
      const d = fromDay(m);
      out.push({ s: Math.max(m, a), e: Math.min(nextMonth(m), b + 1), label: `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` });
    }
    return out;
  };
  if (unit === 'day') {
    const bottom = [];
    for (let d = lo; d <= hi; d++) {
      const dow = fromDay(d).getUTCDay();
      bottom.push({ s: d, e: d + 1, label: String(fromDay(d).getUTCDate()), weekend: dow === 0 || dow === 6 });
    }
    return { top: month(lo, hi), bottom };
  }
  if (unit === 'week') {
    const bottom = [];
    for (let w = lo; w <= hi; w += 7) bottom.push({ s: w, e: Math.min(w + 7, hi + 1), label: `${MONTHS[fromDay(w).getUTCMonth()]} ${fromDay(w).getUTCDate()}` });
    return { top: month(lo, hi), bottom };
  }
  const bottom = month(lo, hi).map((m) => ({ ...m, label: m.label.slice(0, 3) }));
  const top = [];
  for (let y = fromDay(lo).getUTCFullYear(); y <= fromDay(hi).getUTCFullYear(); y++) {
    const s = Math.max(toDay(`${y}-01-01`), lo), e = Math.min(toDay(`${y + 1}-01-01`), hi + 1);
    top.push({ s, e, label: String(y) });
  }
  return { top, bottom };
}

export default function Gantt({ tasks, catById, canEdit, skipWeekends, onSkipWeekends, selected, onToggleSelect, selectedCount, onDeleteSelected, unit, zoom, onZoomBy, todaySignal, onReorder, onChange, onOpen, onToggleDone }) {
  const scrollRef = useRef(null);
  const formatDate = useFormatDate();
  const anchor = useRef(toDay(todayStr()));
  const lastSignal = useRef(null);
  const [drag, setDrag] = useState(null); // bar being moved/resized: {id, s, e}
  const [rowDrag, setRowDrag] = useState(null); // {id, overId, after}

  const ppd = BASE_PX[unit] * zoom;
  const today = toDay(todayStr());

  const { lo, hi } = useMemo(() => {
    let a = today - 14, b = today + 45;
    if (tasks.length) {
      a = Math.min(...tasks.map((t) => toDay(t.start_date)));
      b = Math.max(...tasks.map((t) => toDay(t.end_date)));
    }
    const pad = unit === 'day' ? 7 : unit === 'week' ? 21 : 60;
    a -= pad; b += pad;
    if (b - a < 60) b = a + 60;
    if (unit === 'week') { a = startOfWeek(a); b = startOfWeek(b) + 6; }
    if (unit === 'month') { a = startOfMonth(a); b = nextMonth(b) - 1; }
    return { lo: a, hi: b };
  }, [tasks, unit, today]);

  const totalW = (hi - lo + 1) * ppd;
  const x = (d) => (d - lo) * ppd;
  const tiers = useMemo(() => buildTiers(lo, hi, unit), [lo, hi, unit]);

  // Keep the same day centred when zoom/unit/range changes; jump to today on request.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (lastSignal.current !== todaySignal) { anchor.current = today; lastSignal.current = todaySignal; }
    el.scrollLeft = (anchor.current - lo) * ppd - (el.clientWidth - LEFT) / 2;
  }, [ppd, lo, todaySignal, today]);

  const onScroll = () => {
    const el = scrollRef.current;
    anchor.current = lo + (el.scrollLeft + (el.clientWidth - LEFT) / 2) / ppd;
  };

  // Ctrl/Cmd + wheel zooms (needs a non-passive listener to preventDefault)
  useEffect(() => {
    const el = scrollRef.current;
    const h = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      onZoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, [onZoomBy]);

  // ----- bar drag (move / resize) -----
  const startBar = (e, t, mode) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX, s0 = toDay(t.start_date), e0 = toDay(t.end_date);
    let moved = false, last = { s: s0, e: e0 };
    const move = (ev) => {
      if (!canEdit) return;
      if (Math.abs(ev.clientX - x0) > 3) moved = true;
      const d = Math.round((ev.clientX - x0) / ppd);
      let s = s0, en = e0;
      if (mode === 'move') { s += d; en += d; }
      else if (mode === 'left') s = Math.min(s0 + d, e0);
      else en = Math.max(e0 + d, s0);
      if (skipWeekends && d !== 0) {
        if (mode === 'move') {
          const n = countDays(s0, e0, true); // keep the working-day length
          if (n > 0) { s = toWeekday(s, d > 0 ? 1 : -1); en = endDay(s, n, true); }
        } else if (mode === 'left' && isWeekend(s)) {
          s = toWeekday(s) <= e0 ? toWeekday(s) : toWeekday(s, -1);
        } else if (mode === 'right' && isWeekend(en)) {
          en = toWeekday(en, -1) >= s0 ? toWeekday(en, -1) : toWeekday(en);
        }
      }
      last = { s, e: en };
      if (moved) setDrag({ id: t.id, ...last });
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      setDrag(null);
      if (!moved) return onOpen(t);
      if (canEdit && (last.s !== s0 || last.e !== e0)) onChange(t, { start_date: fmt(last.s), end_date: fmt(last.e) });
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // ----- row drag (reprioritise) -----
  const onRowDragOver = (e, t) => {
    if (!rowDrag) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    if (rowDrag.overId !== t.id || rowDrag.after !== after) setRowDrag({ ...rowDrag, overId: t.id, after });
  };
  const onRowDrop = (e) => {
    e.preventDefault();
    if (!rowDrag || rowDrag.overId == null || rowDrag.overId === rowDrag.id) return setRowDrag(null);
    const ids = tasks.map((t) => t.id).filter((i) => i !== rowDrag.id);
    const at = ids.indexOf(rowDrag.overId) + (rowDrag.after ? 1 : 0);
    ids.splice(at, 0, rowDrag.id);
    setRowDrag(null);
    if (ids.some((id, i) => id !== tasks[i].id)) onReorder(ids);
  };

  const todayX = x(today);

  return (
    <div className="gantt-scroll" ref={scrollRef} onScroll={onScroll}>
      <div style={{ width: LEFT + totalW, minHeight: '100%' }}>
        <div className="g-head">
          <div className="g-corner" style={{ width: LEFT }}>Tasks
            {selectedCount > 0 && (
              <button type="button" className="btn danger g-delete" onClick={onDeleteSelected}>Delete ({selectedCount})</button>
            )}
            <label className="g-skip" title={canEdit ? 'Count only Monday to Friday' : 'Only owners and editors can change this'}>
              <input type="checkbox" checked={skipWeekends} disabled={!canEdit} onChange={(e) => onSkipWeekends(e.target.checked)} />
              Skip weekends
            </label>
          </div>
          <div style={{ width: totalW }}>
            {['top', 'bottom'].map((tier) => (
              <div key={tier} className={`g-tier ${tier}`} style={{ width: totalW }}>
                {tiers[tier].map((s) => {
                  const w = (s.e - s.s) * ppd;
                  return (
                    <div key={s.s} className={`g-seg${s.weekend ? ' weekend' : ''}`} style={{ left: x(s.s), width: w }}>
                      {w >= (tier === 'top' ? 40 : 20) ? s.label : ''}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="g-body">
          <div className="g-grid" style={{ left: LEFT, width: totalW }}>
            {tiers.bottom.map((s) => (
              <div key={s.s} className={`g-line${s.weekend ? ' weekend' : ''}`} style={{ left: x(s.s), width: (s.e - s.s) * ppd }} />
            ))}
            {today >= lo && today <= hi && <div className="g-today" style={{ left: todayX, width: Math.max(2, ppd) }} />}
          </div>

          {tasks.map((t, i) => {
            const cat = catById[t.category_id];
            const color = cat?.color || '#94a3b8';
            const d = drag?.id === t.id ? drag : null;
            const s = d ? d.s : toDay(t.start_date), en = d ? d.e : toDay(t.end_date);
            const w = (en - s + 1) * ppd;
            const days = countDays(s, en, skipWeekends);
            const estimate = `${days} ${skipWeekends ? 'working ' : ''}day${days === 1 ? '' : 's'}`;
            const over = rowDrag && rowDrag.overId === t.id && rowDrag.id !== t.id;
            return (
              <div
                key={t.id}
                className={`g-row${rowDrag?.id === t.id ? ' dragging' : ''}${over ? (rowDrag.after ? ' drop-after' : ' drop-before') : ''}`}
                style={{ height: ROW }}
                onDragOver={(e) => onRowDragOver(e, t)}
                onDrop={onRowDrop}
              >
                <div
                  className="g-left"
                  style={{ width: LEFT }}
                  draggable={canEdit}
                  onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(t.id)); setRowDrag({ id: t.id, overId: null, after: false }); }}
                  onDragEnd={() => setRowDrag(null)}
                >
                  <div
                    className={`g-card${canEdit && selected.has(t.id) ? ' selected' : ''}`}
                    {...(canEdit && {
                      tabIndex: 0,
                      role: 'group',
                      'aria-label': `${t.title}${selected.has(t.id) ? ', selected' : ''}. Press space to select.`,
                      onClick: (e) => { if (!e.target.closest('input, button')) onToggleSelect(t.id); },
                      onKeyDown: (e) => { if (e.key === ' ' && e.target === e.currentTarget) { e.preventDefault(); onToggleSelect(t.id); } },
                    })}
                  >
                    {canEdit && <span className="grip" title="Drag to reorder">⋮⋮</span>}
                    <span className="g-num">{i + 1}</span>
                    {canEdit && <input type="checkbox" checked={selected.has(t.id)} onChange={() => onToggleSelect(t.id)} title="Select task" aria-label={`Select ${t.title}`} />}
                    <span className="dot" style={{ background: color }} title={cat?.name || 'Uncategorized'} />
                    <div className="g-info">
                      <div className="g-name">
                        <button className={`g-title${t.status === 'done' ? ' done' : ''}`} onClick={() => onOpen(t)} title={t.title}>{t.title}</button>
                        <span className="g-days" title={estimate}>{days}d</span>
                        <button type="button" className={`g-done${t.status === 'done' ? ' on' : ''}`} disabled={!canEdit} onClick={() => onToggleDone(t)}
                          aria-pressed={t.status === 'done'} title={t.status === 'done' ? 'Done (click to reopen)' : 'Mark done'}>✓</button>
                      </div>
                      <span className="g-dates">{formatDate(fmt(s))} → {formatDate(fmt(en))}</span>
                    </div>
                  </div>
                </div>
                <div className="g-cell" style={{ width: totalW }}>
                  <div
                    className={`g-bar${canEdit ? ' editable' : ''}${t.status === 'done' ? ' done' : ''}${d ? ' active' : ''}`}
                    style={{ left: x(s), width: w, background: color }}
                    onMouseDown={(e) => startBar(e, t, 'move')}
                    title={`${t.title}\n${formatDate(fmt(s))} → ${formatDate(fmt(en))}\n${estimate}${cat ? `\n${cat.name}` : ''}`}
                  >
                    {canEdit && <span className="h l" onMouseDown={(e) => startBar(e, t, 'left')} />}
                    <span className="g-bar-label">{w > 50 ? t.title : ''}</span>
                    {canEdit && <span className="h r" onMouseDown={(e) => startBar(e, t, 'right')} />}
                  </div>
                </div>
              </div>
            );
          })}
          {!tasks.length && <div className="g-empty" style={{ left: LEFT }}>No tasks yet — click “+ Task” to add one.</div>}
        </div>
      </div>
    </div>
  );
}
