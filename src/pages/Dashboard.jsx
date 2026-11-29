import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api.js'
import { ksh, shortDate, METHOD_LABEL } from '../lib/format.js'
import { ThemeToggle, useToast } from '../components/ui.jsx'

function daysUntil(dateStr) {
  if (!dateStr) return null
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return null
  const diff = Math.ceil((d - new Date()) / (1000 * 60 * 60 * 24))
  return diff
}

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [q, setQ] = useState('')
  const toast = useToast()

  useEffect(() => {
    let alive = true
    api.get('public/summary')
      .then((d) => { if (alive) setData(d) })
      .catch((e) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [])

  const s = data?.settings || {}
  const title = s.deceasedName || 'In loving memory'
  useEffect(() => {
    if (s.deceasedName) document.title = `In memory of ${s.deceasedName}`
  }, [s.deceasedName])

  const target = s.targetAmount || 0
  const raised = data?.totalRaised || 0
  const pct = target > 0 ? Math.min(100, Math.round((raised / target) * 100)) : 0
  const remaining = Math.max(0, target - raised)
  const burialIn = daysUntil(s.burialDate)

  const list = (data?.contributions || []).filter((c) =>
    !q || c.name.toLowerCase().includes(q.toLowerCase()))

  function copyNumber() {
    if (!s.pochiNumber) return
    navigator.clipboard?.writeText(s.pochiNumber.replace(/\s/g, '')).then(
      () => toast.ok('Pochi number copied.'),
      () => toast.err('Could not copy.'))
  }

  return (
    <div className="page">
      <div className="wrap">
        <header className="between" style={{ marginBottom: 26 }}>
          <div className="eyebrow">Harambee · Funeral Fund</div>
          <div className="row" style={{ gap: 8 }}>
            <ThemeToggle />
            <Link className="btn btn-sm" to="/login">Admin sign in</Link>
          </div>
        </header>

        <section className="center reveal" style={{ marginBottom: 24 }}>
          <div className="eyebrow" style={{ color: 'var(--gold)' }}>In loving memory</div>
          <h1 style={{ fontSize: 'clamp(28px, 6vw, 48px)', marginTop: 10 }}>{title}</h1>
          {s.burialDate && (
            <p className="muted" style={{ marginTop: 10 }}>
              Burial on {shortDate(s.burialDate)}
              {burialIn != null && burialIn >= 0 && <> · <strong>{burialIn === 0 ? 'today' : `in ${burialIn} day${burialIn === 1 ? '' : 's'}`}</strong></>}
            </p>
          )}
        </section>

        {error && (
          <div className="neu card center" style={{ color: 'var(--danger)' }}>
            Couldn't load the records right now. Please refresh in a moment.
          </div>
        )}

        {!data && !error && <div className="skeleton" style={{ height: 180, marginBottom: 20 }} />}

        {data && (
          <>
            {s.appealMessage && (
              <div className="neu card reveal" style={{ marginBottom: 18, whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
                {s.appealMessage}
              </div>
            )}

            {/* Target progress */}
            {target > 0 && (
              <div className="neu card reveal" style={{ marginBottom: 18 }}>
                <div className="between" style={{ marginBottom: 10 }}>
                  <span className="eyebrow">Raised so far</span>
                  <span className="muted">{pct}% of {ksh(target)}</span>
                </div>
                <div className="display-num" style={{ fontSize: 'clamp(26px, 5vw, 40px)', color: 'var(--gold)' }}>{ksh(raised)}</div>
                <div className="neu-inset" style={{ height: 16, borderRadius: 999, marginTop: 14, overflow: 'hidden' }}>
                  <div style={{ width: pct + '%', height: '100%', borderRadius: 999, background: 'linear-gradient(90deg, var(--accent), var(--gold))', transition: 'width 600ms var(--ease)' }} />
                </div>
                {remaining > 0 && <p className="muted" style={{ marginTop: 10, fontSize: 14 }}>{ksh(remaining)} to reach the target.</p>}
              </div>
            )}

            {/* Send-to card */}
            {s.pochiNumber && (
              <div className="neu card between reveal" style={{ marginBottom: 22 }}>
                <div>
                  <div className="eyebrow">Send your contribution</div>
                  <div style={{ marginTop: 8, fontSize: 18, fontWeight: 600 }}>Pochi la Biashara · {s.pochiNumber}</div>
                  {s.pochiName && <div className="muted" style={{ marginTop: 2 }}>{s.pochiName}</div>}
                  <p className="faint" style={{ fontSize: 13, marginTop: 8 }}>No amount is too small. Every coin counts. 🤍</p>
                </div>
                <button className="btn btn-primary" onClick={copyNumber}>Copy number</button>
              </div>
            )}

            <div className="grid grid-3" style={{ marginBottom: 22 }}>
              <div className="neu card center"><div className="eyebrow">Total raised</div>
                <div className="display-num" style={{ fontSize: 'clamp(22px, 4vw, 32px)', color: 'var(--gold)', marginTop: 6 }}>{ksh(raised)}</div></div>
              <div className="neu card center"><div className="eyebrow">Contributions</div>
                <div className="display-num" style={{ fontSize: 32, marginTop: 6 }}>{data.count}</div></div>
              <div className="neu card center"><div className="eyebrow">Contributors</div>
                <div className="display-num" style={{ fontSize: 32, marginTop: 6 }}>{data.contributors}</div></div>
            </div>

            <div className="between" style={{ margin: '28px 0 14px' }}>
              <h2 style={{ fontSize: 22 }}>Contributions</h2>
              {data.count > 0 && (
                <input className="input" style={{ maxWidth: 230 }} placeholder="Search a name…"
                  value={q} onChange={(e) => setQ(e.target.value)} />
              )}
            </div>

            {data.count === 0 ? (
              <div className="neu card empty">
                <div className="icon">🤍</div>
                <h3 style={{ marginTop: 10, fontSize: 20 }}>No contributions recorded yet</h3>
                <p className="muted" style={{ marginTop: 8 }}>As contributions come in, they appear here and update for everyone.</p>
              </div>
            ) : (
              <ul className="list">
                {list.map((c) => (
                  <li key={c.id} className="neu-sm item reveal">
                    <div className="top">
                      <span className="name">{c.name}</span>
                      <span className="amt money">{ksh(c.amount)}</span>
                    </div>
                    <div className="meta">
                      <span className="chip">{METHOD_LABEL[c.method] || c.method}</span>
                      <span className="dot" /><span>{shortDate(c.contributed_on)}</span>
                      {c.verified && <span className="badge ok" style={{ marginLeft: 'auto' }}>Received</span>}
                    </div>
                  </li>
                ))}
                {list.length === 0 && <li className="muted center" style={{ padding: 20 }}>No name matches “{q}”.</li>}
              </ul>
            )}
          </>
        )}

        <footer className="center muted" style={{ marginTop: 40, fontSize: 13 }}>
          Thank you for standing with the family during this time. 🤍
        </footer>
      </div>
    </div>
  )
}
