const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dayNum = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / 86400000);
const fromDay = (n) => new Date(n * 86400000);
const STATUS = { todo: 'To do', in_progress: 'In progress', done: 'Done' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ganttSvg(tasks, catColor) {
  if (!tasks.length) return '<p class="muted">No tasks yet.</p>';
  const LEFT = 240, ROW = 30, HEAD = 44, PAD = 3;
  const min = Math.min(...tasks.map((t) => dayNum(t.start_date))) - PAD;
  const max = Math.max(...tasks.map((t) => dayNum(t.end_date))) + PAD;
  const span = max - min + 1;
  const ppd = Math.max(2, Math.min(32, 880 / span));
  const W = LEFT + span * ppd;
  const H = HEAD + tasks.length * ROW;
  const x = (d) => LEFT + (d - min) * ppd;
  let g = '';
  // month ticks
  for (let d = min; d <= max; d++) {
    const dt = fromDay(d);
    if (dt.getUTCDate() === 1 || d === min) {
      const label = `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
      g += `<line x1="${x(d)}" y1="0" x2="${x(d)}" y2="${H}" stroke="#e5e7eb"/><text x="${x(d) + 4}" y="16" class="hd">${label}</text>`;
    }
  }
  // week ticks (Mondays) when zoomed enough to be legible
  if (ppd >= 6) {
    for (let d = min; d <= max; d++) {
      const dt = fromDay(d);
      if (dt.getUTCDay() === 1) {
        g += `<line x1="${x(d)}" y1="24" x2="${x(d)}" y2="${H}" stroke="#f1f5f9"/><text x="${x(d) + 2}" y="36" class="hd2">${dt.getUTCDate()}</text>`;
      }
    }
  }
  const now = dayNum(new Date().toISOString().slice(0, 10));
  if (now >= min && now <= max) g += `<line x1="${x(now)}" y1="24" x2="${x(now)}" y2="${H}" stroke="#ef4444" stroke-dasharray="4 3"/>`;
  tasks.forEach((t, i) => {
    const y = HEAD + i * ROW;
    const s = dayNum(t.start_date), e = dayNum(t.end_date);
    const c = catColor(t);
    g += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#f1f5f9"/>`;
    const title = t.title.length > 34 ? t.title.slice(0, 33) + '…' : t.title;
    g += `<text x="8" y="${y + 19}" class="lbl${t.status === 'done' ? ' done' : ''}">${i + 1}. ${esc(title)}</text>`;
    g += `<rect x="${x(s)}" y="${y + 6}" width="${(e - s + 1) * ppd}" height="${ROW - 12}" rx="4" fill="${c}" opacity="${t.status === 'done' ? 0.5 : 1}"><title>${esc(t.title)} (${t.start_date} → ${t.end_date})</title></rect>`;
  });
  g += `<line x1="${LEFT}" y1="0" x2="${LEFT}" y2="${H}" stroke="#cbd5e1"/>`;
  return `<div class="scroll"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg></div>`;
}

export function renderReport({ board, categories, tasks, members }, user) {
  const cats = new Map(categories.map((c) => [c.id, c]));
  const catColor = (t) => cats.get(t.category_id)?.color || '#94a3b8';
  const catName = (t) => cats.get(t.category_id)?.name || 'Uncategorized';
  const counts = { todo: 0, in_progress: 0, done: 0 };
  tasks.forEach((t) => counts[t.status]++);
  const pct = tasks.length ? Math.round((counts.done / tasks.length) * 100) : 0;
  const todayStr = new Date().toISOString().slice(0, 10);
  const overdue = tasks.filter((t) => t.status !== 'done' && t.end_date < todayStr).length;

  const rows = tasks.map((t, i) => `<tr>
    <td>${i + 1}</td><td><strong>${esc(t.title)}</strong>${t.description ? `<div class="muted">${esc(t.description)}</div>` : ''}</td>
    <td><span class="chip" style="background:${catColor(t)}22;color:${catColor(t)};border-color:${catColor(t)}66">${esc(catName(t))}</span></td>
    <td><span class="st st-${t.status}">${STATUS[t.status]}</span></td>
    <td>${t.start_date}</td><td>${t.end_date}</td></tr>`).join('');

  const legend = categories.map((c) => `<span class="chip" style="background:${c.color}22;color:${c.color};border-color:${c.color}66">${esc(c.name)} · ${tasks.filter((t) => t.category_id === c.id).length}</span>`).join(' ');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(board.name)} — Report</title>
<style>
body{font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;max-width:1100px;margin:32px auto;padding:0 20px}
h1{margin:0 0 4px}h2{margin:32px 0 12px;font-size:18px}.muted{color:#64748b;font-size:12px}
.cards{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.card{border:1px solid #e2e8f0;border-radius:10px;padding:12px 18px;min-width:120px}
.card b{display:block;font-size:24px}.bar{height:8px;background:#e2e8f0;border-radius:99px;overflow:hidden;margin-top:6px}.bar i{display:block;height:100%;background:#22c55e}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top}th{background:#f8fafc;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#475569}
.chip{display:inline-block;border:1px solid;border-radius:99px;padding:1px 10px;font-size:12px;font-weight:600}
.st{font-size:12px;font-weight:600}.st-todo{color:#64748b}.st-in_progress{color:#2563eb}.st-done{color:#16a34a}
.scroll{overflow-x:auto;border:1px solid #e2e8f0;border-radius:10px}svg text{font:12px system-ui,sans-serif;fill:#0f172a}
svg .hd{font-weight:600;fill:#334155}svg .hd2{fill:#94a3b8;font-size:10px}svg .done{fill:#94a3b8;text-decoration:line-through}
@media print{body{margin:0}.scroll{overflow:visible}}
</style></head><body>
<h1>${esc(board.name)}</h1>
<div class="muted">Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC by ${esc(user.name)} · Owner: ${esc(board.owner_name)}${members.length ? ' · Shared with: ' + members.map((m) => esc(m.name)).join(', ') : ''}</div>
<div class="cards">
<div class="card"><b>${tasks.length}</b>Total tasks</div>
<div class="card"><b>${counts.todo}</b>To do</div>
<div class="card"><b>${counts.in_progress}</b>In progress</div>
<div class="card"><b>${counts.done}</b>Done</div>
<div class="card"><b style="color:${overdue ? '#dc2626' : 'inherit'}">${overdue}</b>Overdue</div>
<div class="card" style="min-width:180px"><b>${pct}%</b>Complete<div class="bar"><i style="width:${pct}%"></i></div></div>
</div>
<div>${legend}</div>
<h2>Timeline</h2>${ganttSvg(tasks, catColor)}
<p class="muted">Tasks are listed in priority order (highest first). Dashed red line = today.</p>
<h2>Tasks</h2>
${tasks.length ? `<table><thead><tr><th>#</th><th>Task</th><th>Category</th><th>Status</th><th>Start</th><th>End</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">No tasks yet.</p>'}
</body></html>`;
}
