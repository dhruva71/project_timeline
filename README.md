# Timeline — task boards with a Gantt chart
(Built with Claude for experimentation; do not recommend using in production)

React (Vite) + Node (Express) + SQLite (`node:sqlite`, needs Node 22.5+).

    npm install
    npm run dev        # API :3001, web http://localhost:5173
    npm start          # build client, serve everything from :3001

Data lives in `server/data/` (override with `DATA_DIR`; set `JWT_SECRET` in production).

- Failed sign-ins are limited per IP (5 per email, 20 in total, per 15 minutes).
- Register multiple users; owners share boards by email as **editor** or **viewer**.
- Drag task rows to reprioritise; Gantt rows follow immediately. Drag bars to move, drag edges to resize.
- **Skip weekends** (per board, above the task list) counts task durations in working days; 1 week is 5 days.
- Tick task checkboxes (or click the cards) to select one or more, then **Delete**. ✓ marks a task done. Escape clears the selection.
- Day/Week/Month scales, zoom with −/+ or Ctrl+scroll. Category colours under **Categories**.
- **Export HTML** downloads a standalone report (summary, SVG gantt, task table).
- Date format is a per-user preference, under your name in the top bar. The exported report always uses YYYY-MM-DD.
- Light and dark themes: follows the system setting until you use the toggle. Exported reports are always light.
- Boards auto-refresh every 5s so collaborators' changes appear.
