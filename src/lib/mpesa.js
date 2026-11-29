// Best-effort parser for a pasted Kenyan M-Pesa / Pochi la Biashara
// confirmation SMS. Everything it extracts is only a suggestion the admin
// can correct before saving.
//
// Example:
//   "RLK2ABC3XY Confirmed. You have received Ksh1,000.00 from JOHN DOE
//    254712345678 on 20/11/26 at 3:45 PM. New M-PESA balance is Ksh..."

function titleCase(s) {
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).trim()
}

export function parseMpesa(text) {
  if (!text || typeof text !== 'string') return null
  const t = text.replace(/\s+/g, ' ').trim()
  if (!/confirmed|received|Ksh/i.test(t)) return null

  const out = { method: 'mpesa' }

  // Transaction code — the first token, 8–12 uppercase alphanumerics.
  const code = t.match(/\b([A-Z0-9]{8,12})\b(?=\s+Confirmed)/i)
    || t.match(/^([A-Z0-9]{8,12})\b/)
  if (code) out.reference = code[1].toUpperCase()

  // Amount received (prefer the one right after "received").
  const amt = t.match(/received\s*Ksh\s*([\d,]+(?:\.\d{1,2})?)/i)
    || t.match(/Ksh\s*([\d,]+(?:\.\d{1,2})?)/i)
  if (amt) out.amount = Number(amt[1].replace(/,/g, ''))

  // Sender phone number.
  const phone = t.match(/\b(2547\d{8}|2541\d{8}|07\d{8}|01\d{8})\b/)
  if (phone) out.phone = phone[1]

  // Sender name — between "from" and the phone number or " on ".
  const name = t.match(/from\s+([A-Za-z][A-Za-z'’.\- ]+?)\s+(?:2547\d{8}|2541\d{8}|07\d{8}|01\d{8}|on\b)/i)
  if (name) out.name = titleCase(name[1])

  // Date (dd/mm/yy or dd/mm/yyyy) -> ISO.
  const date = t.match(/on\s+(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i)
  if (date) {
    let [, d, m, y] = date
    if (y.length === 2) y = '20' + y
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    if (!Number.isNaN(new Date(iso).getTime())) out.contributed_on = iso
  }

  // Nothing useful found.
  if (!out.amount && !out.name && !out.reference) return null
  return out
}
