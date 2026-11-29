import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import * as cookie from 'cookie'

const COOKIE_NAME = 'harambee_session'
const MAX_AGE = 60 * 60 * 24 * 7 // 7 days

function secret() {
  const s = process.env.JWT_SECRET
  if (!s || s.length < 16) throw new Error('JWT_SECRET is not set (or too short)')
  return s
}

export async function hashPassword(plain) {
  return bcrypt.hash(plain, 12)
}

export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash)
}

export function issueSession(res, admin) {
  const token = jwt.sign(
    { sub: admin.id, email: admin.email, name: admin.name, role: admin.role },
    secret(),
    { expiresIn: MAX_AGE },
  )
  res.setHeader('Set-Cookie', cookie.serialize(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  }))
}

export function clearSession(res) {
  res.setHeader('Set-Cookie', cookie.serialize(COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  }))
}

// Returns the admin payload from a valid session cookie, or null.
export function currentAdmin(req) {
  try {
    const cookies = cookie.parse(req.headers.cookie || '')
    const token = cookies[COOKIE_NAME]
    if (!token) return null
    return jwt.verify(token, secret())
  } catch {
    return null
  }
}
