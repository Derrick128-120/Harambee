import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { useToast, ThemeToggle } from '../components/ui.jsx'

export default function Login() {
  const { login, admin } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  if (admin) { nav('/admin', { replace: true }) }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await login(email.trim(), password)
      toast.ok('Welcome back.')
      nav('/admin', { replace: true })
    } catch (err) {
      toast.err(err.message || 'Could not sign in.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="wrap" style={{ maxWidth: 440 }}>
        <div className="between" style={{ marginBottom: 26 }}>
          <Link className="btn btn-sm btn-ghost" to="/">← Back</Link>
          <ThemeToggle />
        </div>
        <div className="neu card reveal">
          <div className="eyebrow">Administrators</div>
          <h1 style={{ fontSize: 26, marginTop: 6 }}>Sign in</h1>
          <p className="muted" style={{ marginTop: 8, fontSize: 14 }}>
            Accounts are created by the fund owner. If you need access, ask the owner to add you.
          </p>
          <form onSubmit={submit} style={{ marginTop: 20 }}>
            <div className="field">
              <label>Email</label>
              <input className="input" type="email" autoComplete="username" required
                value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="field">
              <label>Password</label>
              <input className="input" type="password" autoComplete="current-password" required
                value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button className="btn btn-primary" style={{ width: '100%', marginTop: 6 }} disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
