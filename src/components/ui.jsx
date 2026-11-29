import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react'

/* ---------------- Toast ---------------- */
const ToastCtx = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const push = useCallback((message, kind = 'ok') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, message, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200)
  }, [])
  const value = {
    ok: (m) => push(m, 'ok'),
    err: (m) => push(m, 'err'),
  }
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="toast-host">
        {toasts.map((t) => (
          <div key={t.id} className={'toast' + (t.kind === 'err' ? ' err' : '')}>{t.message}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export function useToast() {
  return useContext(ToastCtx) || { ok() {}, err() {} }
}

/* ---------------- Theme toggle ---------------- */
export function ThemeToggle() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('harambee-theme') || 'auto' } catch { return 'auto' }
  })
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
    try { localStorage.setItem('harambee-theme', theme) } catch { /* ignore */ }
  }, [theme])
  const next = theme === 'auto' ? 'light' : theme === 'light' ? 'dark' : 'auto'
  const label = theme === 'auto' ? 'Auto' : theme === 'light' ? 'Light' : 'Dark'
  return (
    <button className="btn btn-sm" onClick={() => setTheme(next)} title="Switch theme" aria-label="Switch theme">
      {label}
    </button>
  )
}

/* ---------------- Modal ---------------- */
export function Modal({ title, children, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(20,24,22,0.42)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div ref={ref} className="neu card reveal" style={{ width: 'min(520px, 100%)', maxHeight: '88vh', overflow: 'auto' }}>
        <div className="between" style={{ marginBottom: 12 }}>
          <h3 style={{ fontSize: 20 }}>{title}</h3>
          <button className="btn btn-sm btn-ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

/* ---------------- Confirm button (two-tap) ---------------- */
export function ConfirmButton({ onConfirm, children, confirmLabel = 'Tap again to confirm', className = 'btn btn-sm btn-danger' }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <button
      className={className}
      onClick={() => { if (armed) { onConfirm(); setArmed(false) } else setArmed(true) }}
    >
      {armed ? confirmLabel : children}
    </button>
  )
}
