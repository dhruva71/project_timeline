import { useEffect, useState, useCallback } from 'react';
import { api, setToken, hasToken, setUnauthHandler } from './api.js';
import Auth from './components/Auth.jsx';
import BoardList from './components/BoardList.jsx';
import BoardView from './components/BoardView.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import UserMenu from './components/UserMenu.jsx';
import { DateFormatContext } from './dateFormat.js';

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

  // Apply at once, and put the old value back if saving fails.
  const setDateFormat = async (dateFormat) => {
    const previous = user.dateFormat;
    setUser((u) => ({ ...u, dateFormat }));
    try { await api.updatePreferences({ dateFormat }); }
    catch (e) {
      setUser((u) => u && { ...u, dateFormat: previous });
      alert(`Could not save your preference: ${e.message}`);
    }
  };

  if (!ready) return <div className="center muted">Loading…</div>;
  if (!user) return (
    <>
      <ThemeToggle className="theme-corner" />
      <Auth onAuth={(r) => { setToken(r.token); setUser(r.user); }} />
    </>
  );

  return (
    <DateFormatContext.Provider value={user.dateFormat || 'auto'}>
      <div className="app">
        <header className="topbar">
          <a className="brand" href="#/">▤ Timeline</a>
          <div className="spacer" />
          <ThemeToggle />
          <UserMenu user={user} onDateFormat={setDateFormat} />
          <button className="btn ghost" onClick={logout}>Sign out</button>
        </header>
        {boardId ? <BoardView key={boardId} id={boardId} user={user} /> : <BoardList />}
      </div>
    </DateFormatContext.Provider>
  );
}
