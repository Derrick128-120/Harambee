import { query } from './_lib/db.js'
import { readBody, sendJson, sendError } from './_lib/respond.js'
import {
  hashPassword, verifyPassword, issueSession, clearSession, currentAdmin,
} from './_lib/auth.js'

// ---- validation helpers -------------------------------------------------

const METHODS = ['mpesa', 'bank', 'cash', 'other']

function toAmount(v) {
  // Tolerate strings like "2,500", "KSh 1,000.00" or " 300 ".
  const cleaned = typeof v === 'string' ? v.replace(/[^\d.]/g, '') : v
  const n = Number(cleaned)
  if (!Number.isFinite(n) || n < 0 || cleaned === '') return null
  return Math.round(n * 100) / 100
}

function str(v, max = 2000) {
  if (v == null) return null
  const s = String(v).trim()
  if (!s) return null
  return s.slice(0, max)
}

function isEmail(v) {
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
}

// ---- main dispatcher ----------------------------------------------------

export async function route(req, res) {
  const url = new URL(req.url, 'http://localhost')
  // On Vercel the path arrives as ?__path=<path> (see vercel.json rewrite);
  // locally it comes straight through as /api/<path>.
  let raw = url.searchParams.get('__path')
  if (raw == null) raw = url.pathname.replace(/^\/api\/?/, '')
  const path = raw.replace(/^\/+/, '').replace(/\/+$/, '')
  const parts = path.split('/').filter(Boolean)
  const method = (req.method || 'GET').toUpperCase()
  const admin = currentAdmin(req)

  const requireAuth = () => {
    if (!admin) { sendError(res, 401, 'Please sign in.'); return false }
    return true
  }
  const requireOwner = () => {
    if (!admin) { sendError(res, 401, 'Please sign in.'); return false }
    if (admin.role !== 'owner') { sendError(res, 403, 'Owner access only.'); return false }
    return true
  }

  try {
    // ---------- public ----------
    if (parts[0] === 'public' && parts[1] === 'summary' && method === 'GET') {
      const rows = (await query(
        `SELECT id, name, amount, method, collector, contributed_on, verified
           FROM contributions ORDER BY contributed_on DESC, created_at DESC`,
      )).rows
      const totalRaised = rows.reduce((s, r) => s + Number(r.amount), 0)
      const settings = (await query('SELECT * FROM fund_settings WHERE id = 1')).rows[0] || {}
      return sendJson(res, 200, {
        contributions: rows,
        totalRaised,
        count: rows.length,
        contributors: new Set(rows.map(r => r.name.toLowerCase())).size,
        settings: {
          deceasedName: settings.deceased_name || null,
          appealMessage: settings.appeal_message || null,
          targetAmount: settings.target_amount != null ? Number(settings.target_amount) : null,
          burialDate: settings.burial_date || null,
          pochiNumber: settings.pochi_number || null,
          pochiName: settings.pochi_name || null,
        },
      })
    }

    // ---------- auth ----------
    if (parts[0] === 'auth' && parts[1] === 'login' && method === 'POST') {
      const body = await readBody(req)
      const email = str(body.email, 200)?.toLowerCase()
      const password = typeof body.password === 'string' ? body.password : ''
      if (!email || !password) return sendError(res, 400, 'Email and password are required.')
      const found = (await query('SELECT * FROM admins WHERE email = $1', [email])).rows[0]
      if (!found || !(await verifyPassword(password, found.password_hash))) {
        return sendError(res, 401, 'Wrong email or password.')
      }
      issueSession(res, found)
      return sendJson(res, 200, { id: found.id, email: found.email, name: found.name, role: found.role })
    }

    if (parts[0] === 'auth' && parts[1] === 'logout' && method === 'POST') {
      clearSession(res)
      return sendJson(res, 200, { ok: true })
    }

    if (parts[0] === 'auth' && parts[1] === 'me' && method === 'GET') {
      if (!admin) return sendJson(res, 200, { admin: null })
      return sendJson(res, 200, { admin: { id: admin.sub, email: admin.email, name: admin.name, role: admin.role } })
    }

    // ---------- contributions ----------
    if (parts[0] === 'contributions') {
      if (parts.length === 1 && method === 'GET') {
        if (!requireAuth()) return
        const rows = (await query(
          `SELECT c.*, a.name AS created_by_name
             FROM contributions c LEFT JOIN admins a ON a.id = c.created_by
            ORDER BY c.contributed_on DESC, c.created_at DESC`,
        )).rows
        return sendJson(res, 200, { contributions: rows })
      }

      if (parts.length === 1 && method === 'POST') {
        if (!requireAuth()) return
        const b = await readBody(req)
        const name = str(b.name, 200)
        const amount = toAmount(b.amount)
        if (!name) return sendError(res, 400, 'Name is required.')
        if (amount == null) return sendError(res, 400, 'A valid amount is required.')
        const methodVal = METHODS.includes(b.method) ? b.method : 'mpesa'
        const row = (await query(
          `INSERT INTO contributions (name, phone, amount, method, reference, collector, evidence, contributed_on, verified, note, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8, CURRENT_DATE),$9,$10,$11) RETURNING *`,
          [name, str(b.phone, 40), amount, methodVal, str(b.reference, 60), str(b.collector, 120),
            str(b.evidence, 4000), str(b.contributed_on, 20), b.verified === true,
            str(b.note, 1000), admin.sub],
        )).rows[0]
        return sendJson(res, 201, { contribution: row })
      }

      if (parts[1] === 'bulk' && method === 'POST') {
        if (!requireAuth()) return
        const b = await readBody(req)
        const items = Array.isArray(b.items) ? b.items : []
        if (!items.length) return sendError(res, 400, 'No rows to import.')
        if (items.length > 1000) return sendError(res, 400, 'Too many rows in one import (max 1000).')
        const inserted = []
        for (const it of items) {
          const name = str(it.name, 200)
          const amount = toAmount(it.amount)
          if (!name || amount == null) continue
          const methodVal = METHODS.includes(it.method) ? it.method : 'mpesa'
          const row = (await query(
            `INSERT INTO contributions (name, phone, amount, method, reference, collector, evidence, contributed_on, verified, note, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8, CURRENT_DATE),$9,$10,$11) RETURNING id`,
            [name, str(it.phone, 40), amount, methodVal, str(it.reference, 60), str(it.collector, 120),
              str(it.evidence, 4000), str(it.contributed_on, 20), it.verified === true,
              str(it.note, 1000), admin.sub],
          )).rows[0]
          inserted.push(row.id)
        }
        return sendJson(res, 201, { imported: inserted.length })
      }

      if (parts.length === 2 && (method === 'PATCH' || method === 'PUT')) {
        if (!requireAuth()) return
        const id = parts[1]
        const b = await readBody(req)
        const fields = []
        const vals = []
        let i = 1
        const set = (col, val) => { fields.push(`${col} = $${i++}`); vals.push(val) }
        if (b.name !== undefined) { const v = str(b.name, 200); if (!v) return sendError(res, 400, 'Name cannot be empty.'); set('name', v) }
        if (b.amount !== undefined) { const v = toAmount(b.amount); if (v == null) return sendError(res, 400, 'Invalid amount.'); set('amount', v) }
        if (b.phone !== undefined) set('phone', str(b.phone, 40))
        if (b.method !== undefined) set('method', METHODS.includes(b.method) ? b.method : 'mpesa')
        if (b.reference !== undefined) set('reference', str(b.reference, 60))
        if (b.collector !== undefined) set('collector', str(b.collector, 120))
        if (b.evidence !== undefined) set('evidence', str(b.evidence, 4000))
        if (b.contributed_on !== undefined) set('contributed_on', str(b.contributed_on, 20))
        if (b.verified !== undefined) set('verified', b.verified === true)
        if (b.note !== undefined) set('note', str(b.note, 1000))
        if (!fields.length) return sendError(res, 400, 'Nothing to update.')
        vals.push(id)
        const row = (await query(
          `UPDATE contributions SET ${fields.join(', ')} WHERE id = $${i} RETURNING *`, vals,
        )).rows[0]
        if (!row) return sendError(res, 404, 'Contribution not found.')
        return sendJson(res, 200, { contribution: row })
      }

      if (parts.length === 2 && method === 'DELETE') {
        if (!requireAuth()) return
        const row = (await query('DELETE FROM contributions WHERE id = $1 RETURNING id', [parts[1]])).rows[0]
        if (!row) return sendError(res, 404, 'Contribution not found.')
        return sendJson(res, 200, { ok: true })
      }
    }

    // ---------- expenses ----------
    if (parts[0] === 'expenses') {
      if (parts.length === 1 && method === 'GET') {
        if (!requireAuth()) return
        const rows = (await query(
          `SELECT e.*, a.name AS created_by_name
             FROM expenses e LEFT JOIN admins a ON a.id = e.created_by
            ORDER BY e.spent_on DESC, e.created_at DESC`,
        )).rows
        return sendJson(res, 200, { expenses: rows })
      }

      if (parts.length === 1 && method === 'POST') {
        if (!requireAuth()) return
        const b = await readBody(req)
        const item = str(b.item, 300)
        const amount = toAmount(b.amount)
        if (!item) return sendError(res, 400, 'Item is required.')
        if (amount == null) return sendError(res, 400, 'A valid amount is required.')
        const paidFrom = b.paid_from === 'own' ? 'own' : 'fund'
        const payer = paidFrom === 'own' ? str(b.payer, 200) : null
        const row = (await query(
          `INSERT INTO expenses (item, amount, category, paid_to, paid_from, payer, reimbursed, spent_on, note, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8, CURRENT_DATE),$9,$10) RETURNING *`,
          [item, amount, str(b.category, 80), str(b.paid_to, 200), paidFrom, payer,
            paidFrom === 'own' ? b.reimbursed === true : false, str(b.spent_on, 20), str(b.note, 1000), admin.sub],
        )).rows[0]
        return sendJson(res, 201, { expense: row })
      }

      if (parts.length === 2 && (method === 'PATCH' || method === 'PUT')) {
        if (!requireAuth()) return
        const id = parts[1]
        const b = await readBody(req)
        const fields = []
        const vals = []
        let i = 1
        const set = (col, val) => { fields.push(`${col} = $${i++}`); vals.push(val) }
        if (b.item !== undefined) { const v = str(b.item, 300); if (!v) return sendError(res, 400, 'Item cannot be empty.'); set('item', v) }
        if (b.amount !== undefined) { const v = toAmount(b.amount); if (v == null) return sendError(res, 400, 'Invalid amount.'); set('amount', v) }
        if (b.category !== undefined) set('category', str(b.category, 80))
        if (b.paid_to !== undefined) set('paid_to', str(b.paid_to, 200))
        if (b.paid_from !== undefined) set('paid_from', b.paid_from === 'own' ? 'own' : 'fund')
        if (b.payer !== undefined) set('payer', str(b.payer, 200))
        if (b.reimbursed !== undefined) set('reimbursed', b.reimbursed === true)
        if (b.spent_on !== undefined) set('spent_on', str(b.spent_on, 20))
        if (b.note !== undefined) set('note', str(b.note, 1000))
        if (!fields.length) return sendError(res, 400, 'Nothing to update.')
        vals.push(id)
        const row = (await query(
          `UPDATE expenses SET ${fields.join(', ')} WHERE id = $${i} RETURNING *`, vals,
        )).rows[0]
        if (!row) return sendError(res, 404, 'Expense not found.')
        return sendJson(res, 200, { expense: row })
      }

      if (parts.length === 2 && method === 'DELETE') {
        if (!requireAuth()) return
        const row = (await query('DELETE FROM expenses WHERE id = $1 RETURNING id', [parts[1]])).rows[0]
        if (!row) return sendError(res, 404, 'Expense not found.')
        return sendJson(res, 200, { ok: true })
      }
    }

    // ---------- settings ----------
    if (parts[0] === 'settings') {
      if (parts.length === 1 && method === 'GET') {
        if (!requireAuth()) return
        const s = (await query('SELECT * FROM fund_settings WHERE id = 1')).rows[0] || {}
        return sendJson(res, 200, { settings: s })
      }
      if (parts.length === 1 && (method === 'PATCH' || method === 'PUT')) {
        if (!requireOwner()) return
        const b = await readBody(req)
        const fields = []
        const vals = []
        let i = 1
        const set = (col, val) => { fields.push(`${col} = $${i++}`); vals.push(val) }
        if (b.deceased_name !== undefined) set('deceased_name', str(b.deceased_name, 200))
        if (b.appeal_message !== undefined) set('appeal_message', str(b.appeal_message, 4000))
        if (b.target_amount !== undefined) set('target_amount', toAmount(b.target_amount))
        if (b.burial_date !== undefined) set('burial_date', str(b.burial_date, 20))
        if (b.pochi_number !== undefined) set('pochi_number', str(b.pochi_number, 40))
        if (b.pochi_name !== undefined) set('pochi_name', str(b.pochi_name, 200))
        if (!fields.length) return sendError(res, 400, 'Nothing to update.')
        set('updated_at', new Date().toISOString())
        vals.push(1)
        const row = (await query(
          `UPDATE fund_settings SET ${fields.join(', ')} WHERE id = $${i} RETURNING *`, vals,
        )).rows[0]
        return sendJson(res, 200, { settings: row })
      }
    }

    // ---------- admins (owner only) ----------
    if (parts[0] === 'admins') {
      if (parts.length === 1 && method === 'GET') {
        if (!requireOwner()) return
        const rows = (await query(
          'SELECT id, email, name, role, created_at FROM admins ORDER BY created_at ASC',
        )).rows
        return sendJson(res, 200, { admins: rows })
      }

      if (parts.length === 1 && method === 'POST') {
        if (!requireOwner()) return
        const b = await readBody(req)
        const email = str(b.email, 200)?.toLowerCase()
        const name = str(b.name, 200)
        const password = typeof b.password === 'string' ? b.password : ''
        const role = b.role === 'owner' ? 'owner' : 'admin'
        if (!isEmail(email)) return sendError(res, 400, 'A valid email is required.')
        if (!name) return sendError(res, 400, 'Name is required.')
        if (password.length < 8) return sendError(res, 400, 'Password must be at least 8 characters.')
        const exists = (await query('SELECT 1 FROM admins WHERE email = $1', [email])).rows[0]
        if (exists) return sendError(res, 409, 'An account with that email already exists.')
        const hash = await hashPassword(password)
        const row = (await query(
          `INSERT INTO admins (email, name, password_hash, role)
           VALUES ($1,$2,$3,$4) RETURNING id, email, name, role, created_at`,
          [email, name, hash, role],
        )).rows[0]
        return sendJson(res, 201, { admin: row })
      }

      if (parts.length === 2 && method === 'DELETE') {
        if (!requireOwner()) return
        if (parts[1] === admin.sub) return sendError(res, 400, 'You cannot delete your own account.')
        const row = (await query(
          "DELETE FROM admins WHERE id = $1 RETURNING id", [parts[1]],
        )).rows[0]
        if (!row) return sendError(res, 404, 'Account not found.')
        return sendJson(res, 200, { ok: true })
      }
    }

    return sendError(res, 404, 'Not found.')
  } catch (err) {
    console.error('[api error]', err)
    const detail = (err && err.code ? err.code + ' | ' : '') + (err && err.message ? err.message : String(err))
    return sendError(res, 500, 'Server error: ' + detail)
  }
}
