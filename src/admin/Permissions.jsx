import { useEffect, useState } from 'react';
import { api } from './api.js';
import { canAccess, pagePermissions } from './permissions.js';
import Loading from './Loading.jsx';

export default function Permissions({ me, toast }) {
  const [data, setData] = useState(null);
  const [email, setEmail] = useState('');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api('/permissions').then((d) => { if (active) setData(d); }).catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [attempt]);
  const target = data?.users.find((u) => u.email === email);
  const protectedUser = target && (target.id === me.id || (me.role !== 'admin' && (target.role === 'admin' || Object.keys(data.pages).some((k) => canAccess(target, k) && !canAccess(me, k)))));
  const select = (value) => {
    setEmail(value);
    const u = data.users.find((x) => x.email === value);
    setForm(u ? { role: u.role, permissions: { ...u.permissions } } : null);
  };
  const save = async (e) => {
    e.preventDefault();
    if (!target || protectedUser) return;
    setSaving(true);
    try {
      const d = await api('/permissions', { method: 'PUT', body: { email, ...form } });
      setData((x) => ({ ...x, users: x.users.map((u) => u.id === d.user.id ? d.user : u) }));
      setForm({ role: d.user.role, permissions: { ...d.user.permissions } });
      toast('Permissions saved');
    } catch (err) { toast(err.message, 'err'); } finally { setSaving(false); }
  };
  return <>
    <header className="ph"><div><h1>Permissions</h1><p className="muted">Manage access to individual admin pages by email.</p></div></header>
    {error ? <p className="err">{error} <button onClick={() => { setError(''); setAttempt((n) => n + 1); }}>Retry</button></p> : !data ? <Loading label="Loading permissions…" /> :
      <form className="lp-edit" onSubmit={save}>
        <section className="card pad lp-sec">
          <label>User email<select value={email} onChange={(e) => select(e.target.value)}>
            <option value="">Select a user</option>{data.users.map((u) => <option key={u.id} value={u.email}>{u.email} · {u.role}</option>)}
          </select></label>
          {form && <label>Role<select disabled={protectedUser || me.role !== 'admin'} value={form.role} onChange={(e) => setForm({ role: e.target.value, permissions: pagePermissions(e.target.value, form.permissions) })}>
            <option value="admin">Admin</option><option value="editor">Editor</option>
          </select></label>}
          {protectedUser && <p className="muted">This account cannot be changed by you.</p>}
        </section>
        {form && <section className="card pad lp-sec"><table className="tbl tbl--static">
          <thead><tr><th>Admin page</th><th>Access</th></tr></thead>
          <tbody>{Object.entries(data.pages).map(([key, label]) => {
            const enabled = form.role === 'admin' || form.permissions[key] === 1;
            return <tr key={key}><td>{label}</td><td><label className="check">
              <input type="checkbox" checked={enabled} disabled={protectedUser || form.role === 'admin' || !canAccess(me, key)} onChange={(e) => setForm({ ...form, permissions: { ...form.permissions, [key]: e.target.checked ? 1 : 0 } })} />
              {enabled ? '1 · View & Edit' : '0 · Hidden'}
            </label></td></tr>;
          })}</tbody>
        </table></section>}
        {form && <button className="btn" disabled={protectedUser || saving}>{saving ? 'Saving…' : 'Save permissions'}</button>}
      </form>}
  </>;
}
