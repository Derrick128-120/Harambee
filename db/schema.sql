-- Harambee funeral fund — database schema (Neon Postgres)
-- Run once with:  npm run db:init   (or paste into the Neon SQL editor)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- People who can log in to manage the fund.
CREATE TABLE IF NOT EXISTS admins (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('owner','admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Money coming IN. Shown on the public dashboard (names + amounts only).
CREATE TABLE IF NOT EXISTS contributions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name           TEXT NOT NULL,
  phone          TEXT,
  amount         NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  method         TEXT NOT NULL DEFAULT 'mpesa' CHECK (method IN ('mpesa','bank','cash','other')),
  reference      TEXT,                 -- M-Pesa code / bank ref
  collector      TEXT,                 -- who received this money
  evidence       TEXT,                 -- pasted SMS / note (admin-only)
  contributed_on DATE NOT NULL DEFAULT CURRENT_DATE,
  verified       BOOLEAN NOT NULL DEFAULT false,
  note           TEXT,
  created_by     UUID REFERENCES admins(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Money going OUT. Admin-only (the private expenditure flow).
CREATE TABLE IF NOT EXISTS expenses (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item       TEXT NOT NULL,
  amount     NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  category   TEXT,                     -- e.g. mortuary, transport, food, church
  paid_to    TEXT,
  -- Where the money came from:
  --   'fund' = paid out of the collected contributions (reduces the pool)
  --   'own'  = someone paid from their own pocket (owed back to them)
  paid_from  TEXT NOT NULL DEFAULT 'fund' CHECK (paid_from IN ('fund','own')),
  payer      TEXT,                     -- who fronted the money (when paid_from = 'own')
  reimbursed BOOLEAN NOT NULL DEFAULT false,
  spent_on   DATE NOT NULL DEFAULT CURRENT_DATE,
  note       TEXT,
  created_by UUID REFERENCES admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Safe to re-run on an older database that predates these columns.
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS paid_from  TEXT NOT NULL DEFAULT 'fund';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS payer      TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS reimbursed BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_contributions_date ON contributions (contributed_on DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (spent_on DESC);

-- A single row of fund details shown on the public appeal page.
CREATE TABLE IF NOT EXISTS fund_settings (
  id             INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  deceased_name  TEXT,
  appeal_message TEXT,
  target_amount  NUMERIC(12,2),
  burial_date    DATE,
  pochi_number   TEXT,
  pochi_name     TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO fund_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
