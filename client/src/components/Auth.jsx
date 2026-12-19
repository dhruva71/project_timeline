import { useState } from 'react';
import { api } from '../api.js';

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      onAuth(mode === 'login' ? await api.login(f) : await api.register(f));
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };

  return (
    <div className="center">
      <form className="panel auth" onSubmit={submit}>
        <h1>▤ Timeline</h1>
        <p className="muted">{mode === 'login' ? 'Sign in to your boards' : 'Create your account'}</p>
        {mode === 'register' && (
          <label>Name<input required value={f.name} onChange={set('name')} autoFocus /></label>
        )}
        <label>Email<input required type="email" value={f.email} onChange={set('email')} autoFocus={mode === 'login'} /></label>
        <label>Password<input required type="password" minLength={mode === 'register' ? 8 : undefined} value={f.password} onChange={set('password')} /></label>
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Register'}</button>
        <button type="button" className="btn link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }}>
          {mode === 'login' ? 'Need an account? Register' : 'Have an account? Sign in'}
        </button>
      </form>
    </div>
  );
}
