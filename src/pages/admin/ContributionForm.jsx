import { useState } from 'react'
import { api } from '../../lib/api.js'
import { todayISO } from '../../lib/format.js'
import { parseMpesa } from '../../lib/mpesa.js'
import { useToast } from '../../components/ui.jsx'

const BLANK = {
  name: '', amount: '', method: 'mpesa', reference: '', collector: '',
  phone: '', contributed_on: todayISO(), evidence: '', note: '', verified: false,
}

export default function ContributionForm({ existing, collectors = [], onSaved, onClose }) {
  const toast = useToast()
  const [f, setF] = useState(existing
    ? { ...BLANK, ...existing, amount: String(existing.amount ?? ''), contributed_on: (existing.contributed_on || todayISO()).slice(0, 10) }
    : BLANK)
  const [paste, setPaste] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((prev) => ({ ...prev, [k]: v }))

  function applyPaste() {
    const parsed = parseMpesa(paste)
    if (!parsed) { toast.err('Could not read that message — fill the fields manually.'); return }
    setF((prev) => ({
      ...prev,
      ...parsed,
      amount: parsed.amount != null ? String(parsed.amount) : prev.amount,
      evidence: paste.trim(),
    }))
    toast.ok('Read the message — please check the fields.')
  }

  async function submit(e) {
    e.preventDefault()
    if (!f.name.trim()) { toast.err('Name is required.'); return }
    if (!(Number(f.amount) >= 0) || f.amount === '') { toast.err('Enter a valid amount.'); return }
    setBusy(true)
    const payload = {
      name: f.name.trim(),
      amount: Number(f.amount),
      method: f.method,
      reference: f.reference.trim() || null,
      collector: f.collector.trim() || null,
      phone: f.phone.trim() || null,
      contributed_on: f.contributed_on || null,
      evidence: f.evidence.trim() || null,
      note: f.note.trim() || null,
      verified: !!f.verified,
    }
    try {
      if (existing) await api.patch('contributions/' + existing.id, payload)
      else await api.post('contributions', payload)
      toast.ok(existing ? 'Contribution updated.' : 'Contribution recorded.')
      onSaved()
    } catch (err) {
      toast.err(err.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      {!existing && (
        <div className="field">
          <label>Paste the M-Pesa message (optional)</label>
          <textarea className="input" rows={3} value={paste} onChange={(e) => setPaste(e.target.value)}
            placeholder="RLK2ABC3 Confirmed. You have received Ksh1,000.00 from JOHN DOE 0712…" />
          <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={applyPaste} disabled={!paste.trim()}>
            Read message
          </button>
        </div>
      )}

      <div className="row">
        <div className="field">
          <label>Name *</label>
          <input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} required />
        </div>
        <div className="field" style={{ flex: '0 1 150px' }}>
          <label>Amount (KSh) *</label>
          <input className="input money" type="number" min="0" step="0.01" inputMode="decimal"
            value={f.amount} onChange={(e) => set('amount', e.target.value)} required />
        </div>
      </div>

      <div className="row">
        <div className="field" style={{ flex: '0 1 140px' }}>
          <label>Method</label>
          <select className="select" value={f.method} onChange={(e) => set('method', e.target.value)}>
            <option value="mpesa">M-Pesa</option>
            <option value="bank">Bank</option>
            <option value="cash">Cash</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="field">
          <label>Reference / code</label>
          <input className="input" value={f.reference} onChange={(e) => set('reference', e.target.value)}
            placeholder="M-Pesa code or bank ref" />
        </div>
      </div>

      <div className="row">
        <div className="field">
          <label>Received by (collector)</label>
          <input className="input" list="collectors" value={f.collector}
            onChange={(e) => set('collector', e.target.value)} placeholder="Who received this money" />
          <datalist id="collectors">
            {collectors.map((c) => <option key={c} value={c} />)}
          </datalist>
        </div>
        <div className="field" style={{ flex: '0 1 160px' }}>
          <label>Date</label>
          <input className="input" type="date" value={f.contributed_on} onChange={(e) => set('contributed_on', e.target.value)} />
        </div>
      </div>

      <div className="field">
        <label>Phone (optional)</label>
        <input className="input" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
      </div>

      <div className="field">
        <label>Evidence / note (M-Pesa text, bank slip note…)</label>
        <textarea className="input" rows={2} value={f.evidence} onChange={(e) => set('evidence', e.target.value)} />
      </div>

      <label className="chip tag" style={{ cursor: 'pointer' }}>
        <input type="checkbox" checked={!!f.verified} onChange={(e) => set('verified', e.target.checked)} />
        Received (money is in M-Pesa / in hand)
      </label>

      <div className="between" style={{ marginTop: 20 }}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : existing ? 'Save changes' : 'Record contribution'}</button>
      </div>
    </form>
  )
}
