import { useState } from 'react'
import { api } from '../../lib/api.js'
import { ksh } from '../../lib/format.js'
import { parseMpesa } from '../../lib/mpesa.js'
import { useToast, Modal } from '../../components/ui.jsx'

// Splits a pasted blob into contribution rows, from either a CSV-ish table
// or a stack of M-Pesa messages.
function parseCsv(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (!lines.length) return []
  const rows = []
  let start = 0
  const header = lines[0].toLowerCase()
  const hasHeader = /name/.test(header) && /amount/.test(header)
  if (hasHeader) start = 1
  for (let i = start; i < lines.length; i++) {
    const cells = lines[i].split(/[,;\t]/).map((c) => c.trim())
    const name = cells[0]
    const amount = Number((cells[1] || '').replace(/[^\d.]/g, ''))
    if (!name || !(amount >= 0) || !cells[1]) continue
    const method = (cells[2] || 'mpesa').toLowerCase()
    rows.push({
      name,
      amount,
      method: ['mpesa', 'bank', 'cash', 'other'].includes(method) ? method : 'mpesa',
      reference: cells[3] || null,
      collector: cells[4] || null,
    })
  }
  return rows
}

function parseMessages(text) {
  // Each message usually starts with a code + "Confirmed".
  const blocks = text.split(/\n(?=\s*[A-Z0-9]{8,12}\s+Confirmed)/i).map((b) => b.trim()).filter(Boolean)
  const list = blocks.length > 1 ? blocks : text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean)
  const rows = []
  for (const b of list) {
    const p = parseMpesa(b)
    if (p && p.name && p.amount != null) rows.push({ ...p, evidence: b })
  }
  return rows
}

export default function ImportModal({ onClose, onDone }) {
  const toast = useToast()
  const [mode, setMode] = useState('csv')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const rows = mode === 'csv' ? parseCsv(text) : parseMessages(text)
  const total = rows.reduce((s, r) => s + Number(r.amount), 0)

  async function doImport() {
    if (!rows.length) { toast.err('Nothing to import yet.'); return }
    setBusy(true)
    try {
      const { imported } = await api.post('contributions/bulk', { items: rows })
      toast.ok(`Imported ${imported} contribution${imported === 1 ? '' : 's'}.`)
      onDone()
    } catch (err) {
      toast.err(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Import your existing list" onClose={onClose}>
      <div className="tabs neu-inset" style={{ marginBottom: 14, display: 'inline-flex' }}>
        <button className={'tab' + (mode === 'csv' ? ' on' : '')} onClick={() => setMode('csv')}>Table / CSV</button>
        <button className={'tab' + (mode === 'sms' ? ' on' : '')} onClick={() => setMode('sms')}>M-Pesa messages</button>
      </div>

      {mode === 'csv' ? (
        <p className="muted" style={{ fontSize: 13.5, marginBottom: 8 }}>
          One per line: <code>Name, Amount, Method, Reference, Collector</code>. A header row is optional; only name and amount are required.
        </p>
      ) : (
        <p className="muted" style={{ fontSize: 13.5, marginBottom: 8 }}>
          Paste several M-Pesa confirmation messages (one after another). I'll read the name and amount from each.
        </p>
      )}

      <textarea className="input" rows={7} value={text} onChange={(e) => setText(e.target.value)}
        placeholder={mode === 'csv' ? 'Jane Wanjiku, 2000, mpesa, RLK2ABC3, Mama\nPeter Otieno, 1500, cash,, Uncle' : 'RLK2ABC3 Confirmed. You have received Ksh2,000.00 from JANE WANJIKU 0712…'} />

      <div className="neu-inset" style={{ padding: '12px 14px', marginTop: 12, borderRadius: 12 }}>
        <div className="between">
          <span className="muted">Ready to import</span>
          <span><strong>{rows.length}</strong> rows · <strong className="money">{ksh(total)}</strong></span>
        </div>
      </div>

      <div className="between" style={{ marginTop: 18 }}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || !rows.length} onClick={doImport}>
          {busy ? 'Importing…' : `Import ${rows.length || ''} rows`}
        </button>
      </div>
    </Modal>
  )
}
