import { useEffect, useState, useCallback } from 'react';
import { api, setToken, hasToken, setUnauthHandler } from './api.js';
import Auth from './components/Auth.jsx';
import BoardList from './components/BoardList.jsx';
import BoardView from './components/BoardView.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';

const parseHash = () => {
  const m = /^#\/board\/(\d+)/.exec(location.hash);
  return m ? Number(m[1]) : null;
};

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!hasToken());
  const [boardId, setBoardId] = useState(parseHash());

  const logout = useCallback(() => { setToken(null); setUser(null); }, []);

  useEffect(() => {
    setUnauthHandler(logout);
    if (hasToken()) api.me().then((r) => setUser(r.user)).catch(() => {}).finally(() => setReady(true));
    const onHash = () => setBoardId(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [logout]);

  if (!ready) return <div className="center muted">Loading…</div>;
  if (!user) return (
    <>
      <ThemeToggle className="theme-corner" />
      <Auth onAuth={(r) => { setToken(r.token); setUser(r.user); }} />
    </>
  );

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">▤ Timeline</a>
        <div className="spacer" />
        <ThemeToggle />
        <span className="muted">{user.name}</span>
        <button className="btn ghost" onClick={logout}>Sign out</button>
      </header>
      {boardId ? <BoardView key={boardId} id={boardId} user={user} /> : <BoardList />}
    </div>
  );
}
