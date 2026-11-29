import { useState } from 'react'
import { api } from '../../lib/api.js'
import { ksh } from '../../lib/format.js'
import { parseMpesa } from '../../lib/mpesa.js'
import { useToast, Modal } from '../../components/ui.jsx'

// Lines we should never treat as a contribution (appeal text, headers, etc.)
const SKIP = /\b(target|pochi|biashara|send|contribution|prayers?|burial|planned|heartbroken|dignified|no amount|share this|well-?wishers)\b/i

// Paste straight from a WhatsApp group wall. Handles lines like:
//   "1. Annah Moraa Family - Ksh 55,000✅"
//   "Jeria Michieka family -Ksh 46,500"
//   "Mogoa family -ksh20,000"
//   "Dominic Ondieki - ksh 500 (TTF)"
function parseGroupList(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const rows = []
  for (const line of lines) {
    if (SKIP.test(line)) continue
    // optional leading "1." / "1)" numbering, then NAME, then a dash/colon,
    // then an optional Ksh, then the AMOUNT.
    const m = line.match(/^(?:\d+[.)]\s*)?(.+?)\s*[-–—:]\s*(?:ksh|kes)?\.?\s*([\d][\d,]*(?:\.\d+)?)/i)
    if (!m) continue
    const name = m[1].replace(/[-–—:]\s*$/, '').trim()
    const amount = Number(m[2].replace(/,/g, ''))
    const note = (line.match(/\(([^)]+)\)/) || [])[1] || null
    if (!name || name.length > 60 || !(amount >= 0)) continue
    rows.push({ name, amount, method: 'mpesa', note })
  }
  return rows
}

function parseCsv(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (!lines.length) return []
  const rows = []
  let start = 0
  const header = lines[0].toLowerCase()
  if (/name/.test(header) && /amount/.test(header)) start = 1
  for (let i = start; i < lines.length; i++) {
    const cells = lines[i].split(/[,;\t]/).map((c) => c.trim())
    const name = cells[0]
    const amount = Number((cells[1] || '').replace(/[^\d.]/g, ''))
    if (!name || !(amount >= 0) || !cells[1]) continue
    const method = (cells[2] || 'mpesa').toLowerCase()
    rows.push({
      name, amount,
      method: ['mpesa', 'bank', 'cash', 'other'].includes(method) ? method : 'mpesa',
      reference: cells[3] || null,
      collector: cells[4] || null,
    })
  }
  return rows
}

function parseMessages(text) {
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
  const [mode, setMode] = useState('group')
  const [text, setText] = useState('')
  const [received, setReceived] = useState(false)
  const [busy, setBusy] = useState(false)

  const parsed = mode === 'group' ? parseGroupList(text)
    : mode === 'csv' ? parseCsv(text) : parseMessages(text)
  const rows = parsed.map((r) => ({ ...r, verified: received }))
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

  const tabs = [['group', 'Group list'], ['csv', 'Table / CSV'], ['sms', 'M-Pesa messages']]
  const hints = {
    group: 'Paste your WhatsApp list exactly as it is — one person per line, like "1. Annah Moraa Family - Ksh 55,000". I read the name and amount from each line and skip the appeal text.',
    csv: 'One per line: Name, Amount, Method, Reference, Collector. A header row is optional; only name and amount are required.',
    sms: 'Paste several M-Pesa confirmation messages one after another. I read the name and amount from each.',
  }
  const placeholders = {
    group: '1. Annah Moraa Family - Ksh 55,000✅\n2. Kennedy Matoke - ksh 500✅\n3. Jeria Michieka family - Ksh 46,500✅',
    csv: 'Jane Wanjiku, 2000, mpesa, RLK2ABC3, Mama\nPeter Otieno, 1500, cash,, Uncle',
    sms: 'RLK2ABC3 Confirmed. You have received Ksh2,000.00 from JANE WANJIKU 0712…',
  }

  return (
    <Modal title="Add contributions from your list" onClose={onClose}>
      <div className="tabs neu-inset" style={{ marginBottom: 14, display: 'inline-flex', flexWrap: 'wrap' }}>
        {tabs.map(([k, label]) => (
          <button key={k} className={'tab' + (mode === k ? ' on' : '')} onClick={() => setMode(k)}>{label}</button>
        ))}
      </div>

      <p className="muted" style={{ fontSize: 13.5, marginBottom: 8 }}>{hints[mode]}</p>

      <textarea className="input" rows={8} value={text} onChange={(e) => setText(e.target.value)}
        placeholder={placeholders[mode]} />

      <label className="chip tag" style={{ cursor: 'pointer', marginTop: 10 }}>
        <input type="checkbox" checked={received} onChange={(e) => setReceived(e.target.checked)} />
        Mark all as already received (in M-Pesa)
      </label>

      <div className="neu-inset" style={{ padding: '12px 14px', marginTop: 12, borderRadius: 12 }}>
        <div className="between">
          <span className="muted">Ready to add</span>
          <span><strong>{rows.length}</strong> people · <strong className="money">{ksh(total)}</strong></span>
        </div>
      </div>

      <div className="between" style={{ marginTop: 18 }}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || !rows.length} onClick={doImport}>
          {busy ? 'Adding…' : `Add ${rows.length || ''} ${rows.length === 1 ? 'person' : 'people'}`}
        </button>
      </div>
    </Modal>
  )
}
