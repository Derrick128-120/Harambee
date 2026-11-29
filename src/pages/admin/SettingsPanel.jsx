import { useEffect, useState } from 'react'
import { api } from '../../lib/api.js'
import { useToast } from '../../components/ui.jsx'

export default function SettingsPanel() {
  const toast = useToast()
  const [f, setF] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }))

  useEffect(() => {
    api.get('settings').then(({ settings }) => setF({
      deceased_name: settings.deceased_name || '',
      appeal_message: settings.appeal_message || '',
      target_amount: settings.target_amount != null ? String(settings.target_amount) : '',
      burial_date: settings.burial_date ? settings.burial_date.slice(0, 10) : '',
      pochi_number: settings.pochi_number || '',
      pochi_name: settings.pochi_name || '',
    })).catch((e) => toast.err(e.message))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await api.patch('settings', {
        deceased_name: f.deceased_name.trim() || null,
        appeal_message: f.appeal_message.trim() || null,
        target_amount: f.target_amount === '' ? null : Number(f.target_amount),
        burial_date: f.burial_date || null,
        pochi_number: f.pochi_number.trim() || null,
        pochi_name: f.pochi_name.trim() || null,
      })
      toast.ok('Fund details updated.')
    } catch (err) {
      toast.err(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!f) return <div className="skeleton" style={{ height: 240 }} />

  return (
    <div>
      <h2 style={{ fontSize: 22, marginBottom: 4 }}>Fund details</h2>
      <p className="muted" style={{ fontSize: 14, marginBottom: 18 }}>These show on the public appeal page.</p>
      <form onSubmit={submit} className="neu card" style={{ maxWidth: 640 }}>
        <div className="row">
          <div className="field"><label>Name of the departed</label>
            <input className="input" value={f.deceased_name} onChange={(e) => set('deceased_name', e.target.value)} /></div>
          <div className="field" style={{ flex: '0 1 170px' }}><label>Burial date</label>
            <input className="input" type="date" value={f.burial_date} onChange={(e) => set('burial_date', e.target.value)} /></div>
        </div>
        <div className="field"><label>Appeal message</label>
          <textarea className="input" rows={6} value={f.appeal_message} onChange={(e) => set('appeal_message', e.target.value)} /></div>
        <div className="row">
          <div className="field" style={{ flex: '0 1 200px' }}><label>Target (KSh)</label>
            <input className="input money" type="number" min="0" step="1" value={f.target_amount} onChange={(e) => set('target_amount', e.target.value)} /></div>
          <div className="field"><label>Pochi la Biashara number</label>
            <input className="input" value={f.pochi_number} onChange={(e) => set('pochi_number', e.target.value)} /></div>
          <div className="field"><label>Pochi name</label>
            <input className="input" value={f.pochi_name} onChange={(e) => set('pochi_name', e.target.value)} /></div>
        </div>
        <button className="btn btn-primary" disabled={busy} style={{ marginTop: 6 }}>{busy ? 'Saving…' : 'Save details'}</button>
      </form>
    </div>
  )
}
