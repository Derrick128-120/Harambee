// Creates the database tables from db/schema.sql.
// Usage:  DATABASE_URL="postgres://..." node scripts/db-init.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8')

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  console.error('DATABASE_URL is not set.')
  process.exit(1)
}

const client = new pg.Client({
  connectionString,
  ssl: connectionString.includes('localhost') ? false : { rejectUnauthorized: false },
})

try {
  await client.connect()
  await client.query(sql)
  console.log('✓ Database schema is ready.')
} catch (err) {
  console.error('Failed to initialise database:', err.message)
  process.exit(1)
} finally {
  await client.end()
}
