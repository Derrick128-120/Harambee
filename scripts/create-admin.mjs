// Creates (or updates the password of) an admin account directly in the
// database. Use this once to bootstrap the first OWNER account; after that
// you can create other admins from inside the app.
//
// Usage (your password is never printed or stored in code):
//   DATABASE_URL="postgres://..." \
//   ADMIN_EMAIL="you@example.com" ADMIN_NAME="Your Name" \
//   ADMIN_PASSWORD="choose-a-strong-one" ADMIN_ROLE="owner" \
//   node scripts/create-admin.mjs
import pg from 'pg'
import bcrypt from 'bcryptjs'

const { DATABASE_URL, ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD } = process.env
const ADMIN_ROLE = process.env.ADMIN_ROLE === 'admin' ? 'admin' : 'owner'

if (!DATABASE_URL) { console.error('DATABASE_URL is not set.'); process.exit(1) }
if (!ADMIN_EMAIL || !ADMIN_NAME || !ADMIN_PASSWORD) {
  console.error('ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD are all required.')
  process.exit(1)
}
if (ADMIN_PASSWORD.length < 8) { console.error('Password must be at least 8 characters.'); process.exit(1) }

const email = ADMIN_EMAIL.trim().toLowerCase()
const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false },
})

try {
  await client.connect()
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 12)
  await client.query(
    `INSERT INTO admins (email, name, password_hash, role)
     VALUES ($1,$2,$3,$4)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role`,
    [email, ADMIN_NAME.trim(), hash, ADMIN_ROLE],
  )
  console.log(`✓ Admin "${email}" (${ADMIN_ROLE}) is ready. You can now sign in.`)
} catch (err) {
  console.error('Failed:', err.message)
  process.exit(1)
} finally {
  await client.end()
}
