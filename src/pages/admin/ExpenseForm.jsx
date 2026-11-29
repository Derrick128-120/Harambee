import { useState } from 'react'
import { api } from '../../lib/api.js'
import { todayISO } from '../../lib/format.js'
import { useToast } from '../../components/ui.jsx'

const BLANK = {
  item: '', amount: '', category: '', paid_to: '', spent_on: todayISO(),
  note: '', paid_from: 'fund', payer: '', reimbursed: false,
}
const CATEGORIES = ['Mortuary', 'Transport', 'Coffin', 'Food', 'Church', 'Venue', 'Printing', 'Other']

export default function ExpenseForm({ existing, people = [], onSaved, onClose }) {
  const toast = useToast()
  const [f, setF] = useState(existing
    ? { ...BLANK, ...existing, amount: String(existing.amount ?? ''), spent_on: (existing.spent_on || todayISO()).slice(0, 10) }
    : BLANK)
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((prev) => ({ ...prev, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    if (!f.item.trim()) { toast.err('What was the money used for?'); return }
    if (!(Number(f.amount) >= 0) || f.amount === '') { toast.err('Enter a valid amount.'); return }
    if (f.paid_from === 'own' && !f.payer.trim()) { toast.err('Who paid from their own pocket?'); return }
    setBusy(true)
    const payload = {
      item: f.item.trim(),
      amount: Number(f.amount),
      category: f.category.trim() || null,
      paid_to: f.paid_to.trim() || null,
      spent_on: f.spent_on || null,
      note: f.note.trim() || null,
      paid_from: f.paid_from,
      payer: f.paid_from === 'own' ? f.payer.trim() : null,
      reimbursed: f.paid_from === 'own' ? !!f.reimbursed : false,
    }
    try {
      if (existing) await api.patch('expenses/' + existing.id, payload)
      else await api.post('expenses', payload)
      toast.ok(existing ? 'Expense updated.' : 'Expense recorded.')
      onSaved()
    } catch (err) {
      toast.err(err.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="field">
        <label>What was it for? *</label>
        <input className="input" value={f.item} onChange={(e) => set('item', e.target.value)} required
          placeholder="e.g. Mortuary fees" />
      </div>
      <div className="row">
        <div className="field" style={{ flex: '0 1 150px' }}>
          <label>Amount (KSh) *</label>
          <input className="input money" type="number" min="0" step="0.01" inputMode="decimal"
            value={f.amount} onChange={(e) => set('amount', e.target.value)} required />
        </div>
        <div className="field">
          <label>Category</label>
          <input className="input" list="categories" value={f.category} onChange={(e) => set('category', e.target.value)} />
          <datalist id="categories">
            {CATEGORIES.map((c) => <option key={c} value={c} />)}
          </datalist>
        </div>
      </div>

      {/* Where the money came from */}
      <div className="field">
        <label>Paid from</label>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className={'chip tag' + (f.paid_from === 'fund' ? ' on' : '')}
            onClick={() => set('paid_from', 'fund')}>The fund (contributions)</button>
          <button type="button" className={'chip tag' + (f.paid_from === 'own' ? ' on' : '')}
            onClick={() => set('paid_from', 'own')}>Someone's own pocket</button>
        </div>
      </div>

      {f.paid_from === 'own' && (
        <div className="neu-inset" style={{ padding: 14, borderRadius: 12, marginBottom: 15 }}>
          <div className="field" style={{ marginBottom: 12 }}>
            <label>Who paid from their own pocket? *</label>
            <input className="input" list="people" value={f.payer} onChange={(e) => set('payer', e.target.value)}
              placeholder="Name of the person who fronted the money" />
            <datalist id="people">
              {people.map((p) => <option key={p} value={p} />)}
            </datalist>
          </div>
          <label className="chip tag" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={!!f.reimbursed} onChange={(e) => set('reimbursed', e.target.checked)} />
            Already paid back
          </label>
          <p className="faint" style={{ fontSize: 12.5, marginTop: 10 }}>
            This cost is counted, but it does <strong>not</strong> reduce the fund balance — the money is owed back to {f.payer.trim() || 'this person'} until reimbursed.
          </p>
        </div>
      )}

      <div className="field">
        <label>Paid to (optional)</label>
        <input className="input" value={f.paid_to} onChange={(e) => set('paid_to', e.target.value)} placeholder="Vendor / recipient" />
      </div>
      <div className="row">
        <div className="field" style={{ flex: '0 1 170px' }}>
          <label>Date</label>
          <input className="input" type="date" value={f.spent_on} onChange={(e) => set('spent_on', e.target.value)} />
        </div>
        <div className="field">
          <label>Note (optional)</label>
          <input className="input" value={f.note} onChange={(e) => set('note', e.target.value)} />
        </div>
      </div>
      <div className="between" style={{ marginTop: 20 }}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : existing ? 'Save changes' : 'Record expense'}</button>
      </div>
    </form>
  )
}
