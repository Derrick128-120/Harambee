import { ksh, shortDate, METHOD_LABEL } from './format.js'

function csvCell(v) {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

function fileName(ext, settings) {
  const base = (settings?.deceased_name || 'harambee').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()
  return `${base}-fund-${new Date().toISOString().slice(0, 10)}.${ext}`
}

function triggerDownload(content, type, name) {
  const blob = new Blob(['﻿' + content], { type }) // BOM so Excel reads UTF-8
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url) }, 150)
}

// Downloads a spreadsheet (CSV, opens directly in Excel) of everything.
export function downloadSpreadsheet({ contribs = [], expenses = [], totals, settings }) {
  const rows = []
  rows.push(['Harambee Fund — ' + (settings?.deceased_name || '')])
  rows.push(['Generated', new Date().toLocaleString()])
  rows.push([])
  rows.push(['SUMMARY'])
  rows.push(['Total recorded (received + pledged)', totals.raised])
  rows.push(['Received (in hand)', totals.received])
  rows.push(['Pledged (not yet received)', totals.pledged])
  rows.push(['Spent from fund', totals.fundSpent])
  rows.push(['In M-Pesa now (received − spent)', totals.inHand])
  if (totals.ownSpent) rows.push(['Paid from own pocket', totals.ownSpent])
  rows.push([])
  rows.push(['CONTRIBUTIONS'])
  rows.push(['Name', 'Amount (KSh)', 'Method', 'Status', 'Received by', 'Reference', 'Date', 'Phone', 'Note'])
  for (const c of contribs) {
    rows.push([c.name, Number(c.amount), METHOD_LABEL[c.method] || c.method,
      c.verified ? 'Received' : 'Pledged', c.collector || '', c.reference || '',
      (c.contributed_on || '').slice(0, 10), c.phone || '', c.note || ''])
  }
  rows.push([])
  rows.push(['EXPENDITURE'])
  rows.push(['Item', 'Amount (KSh)', 'Category', 'Paid from', 'Paid by', 'Reimbursed', 'Paid to', 'Date', 'Note'])
  for (const e of expenses) {
    rows.push([e.item, Number(e.amount), e.category || '',
      e.paid_from === 'own' ? 'Own pocket' : 'Fund', e.payer || '',
      e.paid_from === 'own' ? (e.reimbursed ? 'Yes' : 'No') : '',
      e.paid_to || '', (e.spent_on || '').slice(0, 10), e.note || ''])
  }
  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
  triggerDownload(csv, 'text/csv;charset=utf-8', fileName('csv', settings))
}

// Opens a clean, printable report the viewer can "Save as PDF".
export function printReport({ contribs = [], expenses = [], totals, settings }) {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
  const w = window.open('', '_blank')
  if (!w) return false

  const cRows = contribs.map((c) => `<tr>
    <td>${esc(c.name)}</td><td class="n">${ksh(c.amount)}</td>
    <td>${esc(METHOD_LABEL[c.method] || c.method)}</td>
    <td>${c.verified ? 'Received' : 'Pledged'}</td>
    <td>${esc(c.collector || '')}</td><td>${esc(shortDate(c.contributed_on))}</td></tr>`).join('')

  const eRows = expenses.map((e) => `<tr>
    <td>${esc(e.item)}</td><td class="n">${ksh(e.amount)}</td>
    <td>${esc(e.category || '')}</td>
    <td>${e.paid_from === 'own' ? 'Own pocket' + (e.payer ? ' · ' + esc(e.payer) : '') + (e.reimbursed ? ' (paid back)' : ' (owed)') : 'Fund'}</td>
    <td>${esc(shortDate(e.spent_on))}</td></tr>`).join('')

  w.document.write(`<!doctype html><html><head><meta charset="utf-8">
    <title>Harambee Fund report</title>
    <style>
      body{font-family:Georgia,'Times New Roman',serif;color:#222;margin:32px;}
      h1{font-size:24px;margin:0 0 2px;} h2{font-size:15px;margin:26px 0 8px;border-bottom:2px solid #444;padding-bottom:4px;}
      .sub{color:#666;font-size:13px;margin-bottom:18px;}
      table{width:100%;border-collapse:collapse;font-size:12.5px;font-family:Arial,sans-serif;}
      th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #ddd;}
      th{background:#f1f1f1;} td.n,th.n{text-align:right;font-variant-numeric:tabular-nums;}
      .sum{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;font-family:Arial,sans-serif;font-size:13px;max-width:460px;}
      .sum div{display:flex;justify-content:space-between;border-bottom:1px dotted #ccc;padding:3px 0;}
      .sum b{font-variant-numeric:tabular-nums;}
      @media print{body{margin:12mm;}}
    </style></head><body>
    <h1>Harambee Fund${settings?.deceased_name ? ' — ' + esc(settings.deceased_name) : ''}</h1>
    <div class="sub">In loving memory${settings?.burial_date ? ' · Burial ' + esc(shortDate(settings.burial_date)) : ''} · Generated ${esc(new Date().toLocaleString())}</div>
    <h2>Summary</h2>
    <div class="sum">
      <div><span>Total recorded</span><b>${ksh(totals.raised)}</b></div>
      <div><span>Received (in hand)</span><b>${ksh(totals.received)}</b></div>
      <div><span>Pledged (not received)</span><b>${ksh(totals.pledged)}</b></div>
      <div><span>Spent from fund</span><b>${ksh(totals.fundSpent)}</b></div>
      <div><span>In M-Pesa now</span><b>${ksh(totals.inHand)}</b></div>
      ${totals.ownSpent ? `<div><span>Paid from own pocket</span><b>${ksh(totals.ownSpent)}</b></div>` : ''}
    </div>
    <h2>Contributions (${contribs.length})</h2>
    <table><thead><tr><th>Name</th><th class="n">Amount</th><th>Method</th><th>Status</th><th>Received by</th><th>Date</th></tr></thead><tbody>${cRows || '<tr><td colspan="6">None yet</td></tr>'}</tbody></table>
    <h2>Expenditure (${expenses.length})</h2>
    <table><thead><tr><th>Item</th><th class="n">Amount</th><th>Category</th><th>Source</th><th>Date</th></tr></thead><tbody>${eRows || '<tr><td colspan="5">None yet</td></tr>'}</tbody></table>
    </body></html>`)
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 350)
  return true
}
