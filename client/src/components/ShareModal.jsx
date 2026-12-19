import { useState } from 'react';
import Modal from './Modal.jsx';
import { api } from '../api.js';

export default function ShareModal({ boardId, members, owner, isOwner, me, onClose, onChanged, onLeft }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [err, setErr] = useState('');

  const run = async (fn) => {
    setErr('');
    try { await fn(); await onChanged(); } catch (e) { setErr(e.message); }
  };

  return (
    <Modal title="Share board" onClose={onClose}>
      <ul className="members">
        <li><div><strong>{owner.owner_name}</strong></div><span className="badge">owner</span></li>
        {members.map((m) => (
          <li key={m.id}>
            <div><strong>{m.name}</strong><div className="muted">{m.email}</div></div>
            {isOwner ? (
              <>
                <select value={m.role} onChange={(e) => run(() => api.setMemberRole(boardId, m.id, e.target.value))}>
                  <option value="editor">Can edit</option>
                  <option value="viewer">Can view</option>
                </select>
                <button className="btn ghost danger" title="Remove" onClick={() => run(() => api.removeMember(boardId, m.id))}>✕</button>
              </>
            ) : (
              <>
                <span className="badge">{m.role}</span>
                {m.id === me.id && (
                  <button className="btn danger" onClick={() => confirm('Leave this board?') && api.removeMember(boardId, m.id).then(onLeft)}>Leave</button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {isOwner ? (
        <form className="row" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.addMember(boardId, email, role); setEmail(''); }); }}>
          <input type="email" required placeholder="Email of a registered user" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="editor">Can edit</option>
            <option value="viewer">Can view</option>
          </select>
          <button className="btn primary">Invite</button>
        </form>
      ) : <p className="muted">Only the owner can manage sharing.</p>}
      {err && <div className="error">{err}</div>}
    </Modal>
  );
}
