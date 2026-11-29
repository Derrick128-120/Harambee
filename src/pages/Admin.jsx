import { useEffect, useMemo, useState, useCallback } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { api } from '../lib/api.js'
import { ksh, shortDate, METHOD_LABEL } from '../lib/format.js'
import { useToast, Modal, ThemeToggle, ConfirmButton } from '../components/ui.jsx'
import ContributionForm from './admin/ContributionForm.jsx'
import ExpenseForm from './admin/ExpenseForm.jsx'
import AdminsPanel from './admin/AdminsPanel.jsx'
import SettingsPanel from './admin/SettingsPanel.jsx'
import ImportModal from './admin/ImportModal.jsx'
import { downloadSpreadsheet, printReport } from '../lib/export.js'

export default function Admin() {
  const { admin, loading, logout } = useAuth()
  const nav = useNavigate()
  const toast = useToast()

  const [tab, setTab] = useState('overview')
  const [contribs, setContribs] = useState(null)
  const [expenses, setExpenses] = useState(null)
  const [editC, setEditC] = useState(null)   // contribution being added/edited
  const [editE, setEditE] = useState(null)   // expense being added/edited
  const [importing, setImporting] = useState(false)
  const [cq, setCq] = useState('')
  const [methodFilter, setMethodFilter] = useState('all')
  const [settings, setSettings] = useState(null)

  const loadContribs = useCallback(async () => {
    try { setContribs((await api.get('contributions')).contributions) } catch (e) { toast.err(e.message) }
  }, [toast])
  const loadExpenses = useCallback(async () => {
    try { setExpenses((await api.get('expenses')).expenses) } catch (e) { toast.err(e.message) }
  }, [toast])

  useEffect(() => {
    if (admin) {
      loadContribs()
      loadExpenses()
      api.get('settings').then((d) => setSettings(d.settings)).catch(() => {})
    }
  }, [admin, loadContribs, loadExpenses])

  const totals = useMemo(() => {
    let raised = 0        // everything recorded (received + pledged)
    let received = 0      // only what is confirmed in M-Pesa / in hand
    for (const c of contribs || []) {
      const amt = Number(c.amount)
      raised += amt
      if (c.verified) received += amt
    }
    const pledged = raised - received   // promised but not yet received
    let fundSpent = 0
    let ownSpent = 0
    const ownByPayer = {}       // total each person paid from their own pocket
    const owedByPayer = {}      // of that, how much is still owed (not reimbursed)
    for (const e of expenses || []) {
      const amt = Number(e.amount)
      if (e.paid_from === 'own') {
        ownSpent += amt
        const k = e.payer || 'Unknown'
        ownByPayer[k] = (ownByPayer[k] || 0) + amt
        if (!e.reimbursed) owedByPayer[k] = (owedByPayer[k] || 0) + amt
      } else {
        fundSpent += amt
      }
    }
    const byMethod = {}
    const byCollector = {}
    for (const c of contribs || []) {
      byMethod[c.method] = (byMethod[c.method] || 0) + Number(c.amount)
      const k = c.collector || 'Unassigned'
      byCollector[k] = (byCollector[k] || 0) + Number(c.amount)
    }
    // Money actually in M-Pesa now = what was received, minus what was spent from the fund.
    return {
      raised, received, pledged, fundSpent, ownSpent,
      inHand: received - fundSpent,
      byMethod, byCollector, ownByPayer, owedByPayer,
    }
  }, [contribs, expenses])

  const collectors = useMemo(
    () => [...new Set((contribs || []).map((c) => c.collector).filter(Boolean))].sort(),
    [contribs])

  const shownContribs = useMemo(() => (contribs || []).filter((c) =>
    (methodFilter === 'all' || c.method === methodFilter)
    && (!cq || c.name.toLowerCase().includes(cq.toLowerCase())
      || (c.reference || '').toLowerCase().includes(cq.toLowerCase()))),
    [contribs, cq, methodFilter])

  if (loading) return <div className="page center muted">Loading…</div>
  if (!admin) { nav('/login', { replace: true }); return null }

  async function delContrib(id) {
    try { await api.del('contributions/' + id); toast.ok('Removed.'); loadContribs() } catch (e) { toast.err(e.message) }
  }
  async function toggleVerify(c) {
    try { await api.patch('contributions/' + c.id, { verified: !c.verified }); loadContribs() } catch (e) { toast.err(e.message) }
  }
  async function delExpense(id) {
    try { await api.del('expenses/' + id); toast.ok('Removed.'); loadExpenses() } catch (e) { toast.err(e.message) }
  }
  async function toggleReimbursed(e) {
    try { await api.patch('expenses/' + e.id, { reimbursed: !e.reimbursed }); loadExpenses() } catch (err) { toast.err(err.message) }
  }

  function copyWhatsApp() {
    const lines = []
    lines.push('*Funeral Harambee — update*')
    lines.push('')
    lines.push(`Total raised: ${ksh(totals.raised)}`)
    lines.push(`Contributions: ${(contribs || []).length}`)
    if (collectors.length) {
      lines.push('')
      lines.push('*Received by:*')
      for (const [k, v] of Object.entries(totals.byCollector)) lines.push(`• ${k}: ${ksh(v)}`)
    }
    lines.push('')
    lines.push('Thank you all for standing with the family. 🤍')
    const text = lines.join('\n')
    navigator.clipboard?.writeText(text).then(
      () => toast.ok('Summary copied — paste it into the WhatsApp group.'),
      () => toast.err('Could not copy automatically.'))
  }

  const TABS = [
    ['overview', 'Overview'],
    ['contributions', 'Contributions'],
    ['expenses', 'Expenditure'],
    ...(admin.role === 'owner' ? [['admins', 'Admins'], ['settings', 'Settings']] : []),
  ]

  return (
    <div className="page">
      <div className="wrap">
        <header className="between" style={{ marginBottom: 18 }}>
          <div>
            <div className="eyebrow">Admin · {admin.name}</div>
            <h1 style={{ fontSize: 26, marginTop: 4 }}>Funeral Harambee</h1>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <ThemeToggle />
            <Link className="btn btn-sm" to="/">View public page</Link>
            <button className="btn btn-sm" onClick={async () => { await logout(); nav('/') }}>Sign out</button>
          </div>
        </header>

        <div className="tabs neu-inset" style={{ marginBottom: 22, display: 'inline-flex' }}>
          {TABS.map(([k, label]) => (
            <button key={k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>

        {/* ---------------- OVERVIEW ---------------- */}
        {tab === 'overview' && (
          <div className="stack reveal">
            <div className="grid grid-2">
              <Tile label="In M-Pesa now (received − spent)" value={ksh(totals.inHand)} color={totals.inHand < 0 ? 'var(--danger)' : 'var(--accent)'} />
              <Tile label="Total recorded (received + pledged)" value={ksh(totals.raised)} color="var(--gold)" />
            </div>
            <div className="grid grid-3">
              <Tile label="Received (in hand)" value={ksh(totals.received)} />
              <Tile label="Pledged (not yet received)" value={ksh(totals.pledged)} color="var(--gold)" />
              <Tile label="Spent from fund" value={ksh(totals.fundSpent)} />
            </div>

            {totals.ownSpent > 0 && (
              <div className="neu card">
                <div className="between" style={{ marginBottom: 8 }}>
                  <h3 style={{ fontSize: 17 }}>Paid from own pocket</h3>
                  <span className="muted">{ksh(totals.ownSpent)} total</span>
                </div>
                <p className="muted" style={{ fontSize: 13.5, marginBottom: 12 }}>
                  Money people spent personally. It does not reduce the fund balance — amounts still owed are shown in gold.
                </p>
                {Object.entries(totals.ownByPayer).map(([k, v]) => (
                  <div key={k} className="between" style={{ padding: '6px 0' }}>
                    <span>{k}</span>
                    <span>
                      <span className="money">{ksh(v)}</span>
                      {totals.owedByPayer[k]
                        ? <span className="badge pending" style={{ marginLeft: 10 }}>owed {ksh(totals.owedByPayer[k])}</span>
                        : <span className="badge ok" style={{ marginLeft: 10 }}>paid back</span>}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-2">
              <div className="neu card">
                <h3 style={{ fontSize: 17, marginBottom: 12 }}>By method</h3>
                {Object.keys(totals.byMethod).length === 0 && <p className="muted">No contributions yet.</p>}
                {Object.entries(totals.byMethod).map(([m, v]) => (
                  <div key={m} className="between" style={{ padding: '6px 0' }}>
                    <span className="chip">{METHOD_LABEL[m] || m}</span>
                    <span className="money">{ksh(v)}</span>
                  </div>
                ))}
              </div>
              <div className="neu card">
                <h3 style={{ fontSize: 17, marginBottom: 12 }}>Received by</h3>
                {Object.keys(totals.byCollector).length === 0 && <p className="muted">No contributions yet.</p>}
                {Object.entries(totals.byCollector).map(([k, v]) => (
                  <div key={k} className="between" style={{ padding: '6px 0' }}>
                    <span>{k}</span><span className="money">{ksh(v)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="neu card between">
              <div>
                <h3 style={{ fontSize: 17 }}>Share an update</h3>
                <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>Copy a clean summary to paste into your WhatsApp group.</p>
              </div>
              <button className="btn btn-primary" onClick={copyWhatsApp}>Copy for WhatsApp</button>
            </div>

            <div className="neu card between">
              <div>
                <h3 style={{ fontSize: 17 }}>Download records</h3>
                <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>All contributions and expenditure, with totals.</p>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn" onClick={() => downloadSpreadsheet({ contribs, expenses, totals, settings })}>Excel</button>
                <button className="btn" onClick={() => { if (!printReport({ contribs, expenses, totals, settings })) toast.err('Allow pop-ups to download the PDF.') }}>PDF</button>
              </div>
            </div>
          </div>
        )}

        {/* ---------------- CONTRIBUTIONS ---------------- */}
        {tab === 'contributions' && (
          <div className="reveal">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2 style={{ fontSize: 22 }}>Contributions <span className="muted" style={{ fontSize: 15 }}>· {(contribs || []).length}</span></h2>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-sm" onClick={() => setImporting(true)}>Import list</button>
                <button className="btn btn-primary btn-sm" onClick={() => setEditC({})}>+ Add</button>
              </div>
            </div>

            <div className="row" style={{ marginBottom: 14, gap: 8, alignItems: 'center' }}>
              <input className="input" style={{ maxWidth: 240 }} placeholder="Search name or code…" value={cq} onChange={(e) => setCq(e.target.value)} />
              <div className="row" style={{ gap: 6 }}>
                {['all', 'mpesa', 'bank', 'cash', 'other'].map((m) => (
                  <button key={m} className={'chip tag' + (methodFilter === m ? ' on' : '')} onClick={() => setMethodFilter(m)}>
                    {m === 'all' ? 'All' : METHOD_LABEL[m]}
                  </button>
                ))}
              </div>
            </div>

            {!contribs && <div className="skeleton" style={{ height: 160 }} />}
            {contribs && contribs.length === 0 && (
              <div className="neu card empty">
                <div className="icon">📝</div>
                <h3 style={{ marginTop: 10, fontSize: 20 }}>No contributions yet</h3>
                <p className="muted" style={{ marginTop: 8 }}>Add one by hand, paste an M-Pesa message, or import your existing list.</p>
                <div className="row" style={{ justifyContent: 'center', marginTop: 16, gap: 8 }}>
                  <button className="btn" onClick={() => setImporting(true)}>Import list</button>
                  <button className="btn btn-primary" onClick={() => setEditC({})}>+ Add contribution</button>
                </div>
              </div>
            )}

            <ul className="list">
              {shownContribs.map((c) => (
                <li key={c.id} className="neu-sm item">
                  <div className="top">
                    <span className="name">{c.name}</span>
                    <span className="amt money">{ksh(c.amount)}</span>
                  </div>
                  <div className="meta">
                    <span className="chip">{METHOD_LABEL[c.method] || c.method}</span>
                    {c.reference && <><span className="dot" /><span>{c.reference}</span></>}
                    {c.collector && <><span className="dot" /><span>via {c.collector}</span></>}
                    <span className="dot" /><span>{shortDate(c.contributed_on)}</span>
                    <span className={'badge ' + (c.verified ? 'ok' : 'pending')} style={{ marginLeft: 'auto' }}>
                      {c.verified ? 'Received' : 'Pledged'}
                    </span>
                  </div>
                  {c.evidence && <div className="neu-inset evidence">{c.evidence}</div>}
                  <div className="row" style={{ gap: 8, marginTop: 12 }}>
                    <button className="btn btn-sm" onClick={() => toggleVerify(c)}>{c.verified ? 'Mark not received' : 'Mark received'}</button>
                    <button className="btn btn-sm" onClick={() => setEditC(c)}>Edit</button>
                    <ConfirmButton onConfirm={() => delContrib(c.id)}>Delete</ConfirmButton>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ---------------- EXPENSES ---------------- */}
        {tab === 'expenses' && (
          <div className="reveal">
            <div className="between" style={{ marginBottom: 14 }}>
              <div>
                <h2 style={{ fontSize: 22 }}>Expenditure</h2>
                <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>
                  From fund <strong className="money">{ksh(totals.fundSpent)}</strong> · Fund balance <strong className="money">{ksh(totals.balance)}</strong>
                  {totals.ownSpent > 0 && <> · Own pocket <strong className="money">{ksh(totals.ownSpent)}</strong></>}
                </p>
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => setEditE({})}>+ Add</button>
            </div>

            {!expenses && <div className="skeleton" style={{ height: 160 }} />}
            {expenses && expenses.length === 0 && (
              <div className="neu card empty">
                <div className="icon">🧾</div>
                <h3 style={{ marginTop: 10, fontSize: 20 }}>No expenses yet</h3>
                <p className="muted" style={{ marginTop: 8 }}>Record money spent from the fund and the balance updates automatically.</p>
                <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setEditE({})}>+ Add expense</button>
              </div>
            )}

            <ul className="list">
              {(expenses || []).map((e) => (
                <li key={e.id} className="neu-sm item">
                  <div className="top">
                    <span className="name">{e.item}</span>
                    <span className="amt money" style={{ color: e.paid_from === 'own' ? 'var(--muted)' : 'var(--danger)' }}>− {ksh(e.amount)}</span>
                  </div>
                  <div className="meta">
                    {e.category && <span className="chip">{e.category}</span>}
                    {e.paid_from === 'own'
                      ? <span className="badge pending">Own pocket · {e.payer || 'unknown'}</span>
                      : <span className="badge ok">From fund</span>}
                    {e.paid_to && <><span className="dot" /><span>to {e.paid_to}</span></>}
                    <span className="dot" /><span>{shortDate(e.spent_on)}</span>
                    {e.paid_from === 'own' && (
                      <span style={{ marginLeft: 'auto' }}>
                        {e.reimbursed
                          ? <span className="badge ok">Paid back</span>
                          : <span className="badge pending">Owed</span>}
                      </span>
                    )}
                  </div>
                  {e.note && <div className="neu-inset evidence">{e.note}</div>}
                  <div className="row" style={{ gap: 8, marginTop: 12 }}>
                    {e.paid_from === 'own' && (
                      <button className="btn btn-sm" onClick={() => toggleReimbursed(e)}>
                        {e.reimbursed ? 'Mark as owed' : 'Mark paid back'}
                      </button>
                    )}
                    <button className="btn btn-sm" onClick={() => setEditE(e)}>Edit</button>
                    <ConfirmButton onConfirm={() => delExpense(e.id)}>Delete</ConfirmButton>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ---------------- ADMINS ---------------- */}
        {tab === 'admins' && admin.role === 'owner' && <div className="reveal"><AdminsPanel me={admin} /></div>}

        {tab === 'settings' && admin.role === 'owner' && <div className="reveal"><SettingsPanel /></div>}
      </div>

      {editC && (
        <Modal title={editC.id ? 'Edit contribution' : 'Record a contribution'} onClose={() => setEditC(null)}>
          <ContributionForm existing={editC.id ? editC : null} collectors={collectors}
            onSaved={() => { setEditC(null); loadContribs() }} onClose={() => setEditC(null)} />
        </Modal>
      )}
      {editE && (
        <Modal title={editE.id ? 'Edit expense' : 'Record an expense'} onClose={() => setEditE(null)}>
          <ExpenseForm existing={editE.id ? editE : null} people={collectors}
            onSaved={() => { setEditE(null); loadExpenses() }} onClose={() => setEditE(null)} />
        </Modal>
      )}
      {importing && <ImportModal onClose={() => setImporting(false)} onDone={() => { setImporting(false); loadContribs() }} />}
    </div>
  )
}

function Tile({ label, value, color }) {
  return (
    <div className="neu card">
      <div className="eyebrow">{label}</div>
      <div className="display-num" style={{ fontSize: 'clamp(22px, 4vw, 30px)', marginTop: 8, color: color || 'var(--fg)' }}>{value}</div>
    </div>
  )
}
