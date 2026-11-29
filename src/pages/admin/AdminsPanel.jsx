import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { shortDate } from '../../lib/format.js'
import { useToast, Modal, ConfirmButton } from '../../components/ui.jsx'

export default function AdminsPanel({ me }) {
  const toast = useToast()
  const [admins, setAdmins] = useState(null)
  const [adding, setAdding] = useState(false)

  async function load() {
    try { setAdmins((await api.get('admins')).admins) }
    catch (e) { toast.err(e.message) }
  }
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function remove(id) {
    try { await api.del('admins/' + id); toast.ok('Account removed.'); load() }
    catch (e) { toast.err(e.message) }
  }

  return (
    <div>
      <div className="between" style={{ marginBottom: 16 }}>
        <div>
          <h2 style={{ fontSize: 22 }}>Administrators</h2>
          <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>People who can sign in and manage the fund.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setAdding(true)}>+ Add admin</button>
      </div>

      {!admins && <div className="skeleton" style={{ height: 120 }} />}
      <ul className="list">
        {admins?.map((a) => (
          <li key={a.id} className="neu-sm item">
            <div className="top">
              <span className="name">{a.name}{a.id === me.id && <span className="muted" style={{ fontWeight: 400 }}> · you</span>}</span>
              <span className={'badge ' + (a.role === 'owner' ? 'pending' : 'ok')}>{a.role}</span>
            </div>
            <div className="meta">
              <span>{a.email}</span><span className="dot" /><span>added {shortDate(a.created_at)}</span>
              {a.id !== me.id && (
                <span style={{ marginLeft: 'auto' }}>
                  <ConfirmButton onConfirm={() => remove(a.id)} confirmLabel="Tap to remove">Remove</ConfirmButton>
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>

      {adding && <AddAdminModal onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load() }} />}
    </div>
  )
}

function AddAdminModal({ onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'admin' })
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    if (f.password.length < 8) { toast.err('Password must be at least 8 characters.'); return }
    setBusy(true)
    try {
      await api.post('admins', { ...f, email: f.email.trim().toLowerCase(), name: f.name.trim() })
      toast.ok('Account created. Share the password with them securely.')
      onSaved()
    } catch (err) {
      toast.err(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Add an administrator" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="field"><label>Name *</label>
          <input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} required /></div>
        <div className="field"><label>Email *</label>
          <input className="input" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} required /></div>
        <div className="field"><label>Temporary password * (min 8 characters)</label>
          <input className="input" value={f.password} onChange={(e) => set('password', e.target.value)} required />
          <p className="faint" style={{ fontSize: 12.5, marginTop: 6 }}>Share this with them privately. They can keep using it to sign in.</p>
        </div>
        <div className="field" style={{ maxWidth: 180 }}><label>Role</label>
          <select className="select" value={f.role} onChange={(e) => set('role', e.target.value)}>
            <option value="admin">Admin</option>
            <option value="owner">Owner</option>
          </select>
        </div>
        <div className="between" style={{ marginTop: 18 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        </div>
      </form>
    </Modal>
  )
}
