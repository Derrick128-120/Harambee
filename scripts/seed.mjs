// Seeds the fund details and the contributions already received.
// Safe to run once after db:init. It fills settings, and inserts the
// starting contributions ONLY if the table is still empty (so re-running
// it will not create duplicates).
//
// Usage:  DATABASE_URL="postgres://..." node scripts/seed.mjs
import pg from 'pg'

const SETTINGS = {
  deceased_name: 'Henry Nyangoka Momanyi',
  target_amount: 500000,
  burial_date: '2026-12-04',
  pochi_number: '0740 551 125',
  pochi_name: 'Derrick Momanyi',
  appeal_message:
`We are heartbroken by the sudden passing of Henry Nyangoka Momanyi in a road accident. As family, friends and well-wishers, we have come together to give him a dignified send-off.

Our target is Ksh 500,000 to cover funeral and burial arrangements.

No amount is too small. Every coin, prayer and shared message brings us closer to honoring his final journey.

Please keep the family in your prayers and share this message widely.`,
}

// Contributions already received (all confirmed ✅).
const CONTRIBUTIONS = [
  { name: 'Annah Moraa Family', amount: 55000 },
  { name: 'Kennedy Matoke', amount: 500 },
  { name: 'Jeria Michieka Family', amount: 46500 },
  { name: 'Hezron Omwenga', amount: 4000 },
  { name: 'Edwin Moimbo', amount: 2000 },
  { name: 'Abiut Motari', amount: 2000 },
  { name: 'Peter Ogeto', amount: 200 },
  { name: 'Douglas Nyakweri', amount: 200 },
  { name: 'Mogoa Family', amount: 20000 },
  { name: 'Ogari Family', amount: 20000 },
  { name: 'Ouro Nyamori', amount: 10000 },
  { name: 'Dominic Ondieki', amount: 500, note: 'TTF' },
]

const connectionString = process.env.DATABASE_URL
if (!connectionString) { console.error('DATABASE_URL is not set.'); process.exit(1) }

const client = new pg.Client({
  connectionString,
  ssl: connectionString.includes('localhost') ? false : { rejectUnauthorized: false },
})

try {
  await client.connect()

  await client.query(
    `INSERT INTO fund_settings (id, deceased_name, appeal_message, target_amount, burial_date, pochi_number, pochi_name)
     VALUES (1,$1,$2,$3,$4,$5,$6)
     ON CONFLICT (id) DO UPDATE SET
       deceased_name = EXCLUDED.deceased_name,
       appeal_message = EXCLUDED.appeal_message,
       target_amount = EXCLUDED.target_amount,
       burial_date = EXCLUDED.burial_date,
       pochi_number = EXCLUDED.pochi_number,
       pochi_name = EXCLUDED.pochi_name,
       updated_at = now()`,
    [SETTINGS.deceased_name, SETTINGS.appeal_message, SETTINGS.target_amount,
      SETTINGS.burial_date, SETTINGS.pochi_number, SETTINGS.pochi_name],
  )
  console.log('✓ Fund details saved.')

  const count = Number((await client.query('SELECT COUNT(*) FROM contributions')).rows[0].count)
  if (count > 0) {
    console.log(`• Contributions table already has ${count} rows — skipping the starting list.`)
  } else {
    let total = 0
    for (const c of CONTRIBUTIONS) {
      await client.query(
        `INSERT INTO contributions (name, amount, method, collector, verified, note)
         VALUES ($1,$2,'mpesa',$3,true,$4)`,
        [c.name, c.amount, SETTINGS.pochi_name, c.note || null],
      )
      total += c.amount
    }
    console.log(`✓ Inserted ${CONTRIBUTIONS.length} contributions, totalling KSh ${total.toLocaleString()}.`)
  }
} catch (err) {
  console.error('Seed failed:', err.message)
  process.exit(1)
} finally {
  await client.end()
}
