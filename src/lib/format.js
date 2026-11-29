export function ksh(amount) {
  const n = Number(amount) || 0
  return 'KSh ' + n.toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

export function shortDate(d) {
  if (!d) return ''
  const date = new Date(d)
  if (Number.isNaN(date.getTime())) return String(d)
  return date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export const METHOD_LABEL = {
  mpesa: 'M-Pesa',
  bank: 'Bank',
  cash: 'Cash',
  other: 'Other',
}
