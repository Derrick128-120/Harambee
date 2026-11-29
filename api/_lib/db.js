import pg from 'pg'

// Return DATE columns (OID 1082) as plain 'YYYY-MM-DD' strings instead of
// JS Date objects, so a date never shifts by a day across timezones.
pg.types.setTypeParser(1082, (v) => v)

// Single pooled client, reused across warm serverless invocations.
let pool

export function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL is not set')
    pool = new pg.Pool({
      connectionString,
      ssl: connectionString.includes('localhost') ? false : { rejectUnauthorized: false },
      max: 3,
    })
  }
  return pool
}

export async function query(text, params) {
  const res = await getPool().query(text, params)
  return res
}
