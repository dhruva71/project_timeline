let token = localStorage.getItem('token');
let onUnauth = () => {};

export const setToken = (t) => {
  token = t;
  if (t) localStorage.setItem('token', t);
  else localStorage.removeItem('token');
};
export const hasToken = () => !!token;
export const setUnauthHandler = (fn) => { onUnauth = fn; };

async function request(method, url, body) {
  const res = await fetch('/api' + url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && token) onUnauth();
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  return res;
}
const json = async (m, u, b) => (await request(m, u, b)).json();

export const api = {
  register: (b) => json('POST', '/auth/register', b),
  login: (b) => json('POST', '/auth/login', b),
  me: () => json('GET', '/me'),
  updatePreferences: (b) => json('PATCH', '/me/preferences', b),
  boards: () => json('GET', '/boards'),
  createBoard: (name) => json('POST', '/boards', { name }),
  renameBoard: (id, name) => json('PATCH', `/boards/${id}`, { name }),
  updateSettings: (id, b) => json('PATCH', `/boards/${id}/settings`, b),
  deleteBoard: (id) => json('DELETE', `/boards/${id}`),
  board: (id) => json('GET', `/boards/${id}`),
  addMember: (id, email, role) => json('POST', `/boards/${id}/members`, { email, role }),
  setMemberRole: (id, uid, role) => json('PATCH', `/boards/${id}/members/${uid}`, { role }),
  removeMember: (id, uid) => json('DELETE', `/boards/${id}/members/${uid}`),
  createCategory: (id, b) => json('POST', `/boards/${id}/categories`, b),
  updateCategory: (id, cid, b) => json('PATCH', `/boards/${id}/categories/${cid}`, b),
  deleteCategory: (id, cid) => json('DELETE', `/boards/${id}/categories/${cid}`),
  createTask: (id, b) => json('POST', `/boards/${id}/tasks`, b),
  updateTask: (id, tid, b) => json('PATCH', `/boards/${id}/tasks/${tid}`, b),
  deleteTask: (id, tid) => json('DELETE', `/boards/${id}/tasks/${tid}`),
  deleteTasks: (id, ids) => json('POST', `/boards/${id}/tasks/delete`, { ids }),
  reorderTasks: (id, ids) => json('PUT', `/boards/${id}/tasks/order`, { ids }),
  async downloadReport(id) {
    const res = await request('GET', `/boards/${id}/report`);
    const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'report.html';
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
