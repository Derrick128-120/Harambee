# Funeral Harambee

A small web app for tracking funeral **contributions** (public) and
**expenditure** (private, behind login) in one shared place, so money
received by different people is recorded together and never counted twice.

- **Public page** (`/`) — the appeal, the target progress, and every
  contribution. Anyone with the link can see it. No login.
- **Admin** (`/admin`) — sign in to record contributions, record
  expenditure, see the balance (raised − spent), and copy a WhatsApp update.
- **Owner** — also manages admin accounts and the fund details (name,
  target, burial date, appeal message, Pochi number).

Stack: React + Vite, Node serverless functions, Neon (Postgres). Built to
deploy on **Vercel**.

---

## 1. Create the database (Neon)

1. Go to <https://neon.tech> → create a project (free tier is fine).
2. Copy the **pooled** connection string from *Connection Details*
   (it looks like `postgresql://user:pass@ep-xxx-pooler.../neondb?sslmode=require`).

## 2. Set up the code

Requires [Node.js](https://nodejs.org) 20 or newer. In the project folder:

```bash
npm install
```

Make your config file by copying the example:

```bash
cp .env.example .env.local      # macOS / Linux / Git Bash
# on Windows PowerShell:  copy .env.example .env.local
```

Open `.env.local` and fill in:

- `DATABASE_URL` — the Neon string from step 1.
- `JWT_SECRET` — any long random string. Generate one with:
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` — your owner login (used once, next step).

## 3. Create the tables, load the data, make your account

Every script reads `.env.local` automatically, so just run:

```bash
npm run db:init       # create the tables
npm run db:seed       # load the fund details + the 12 starting contributions
npm run admin:create  # create your OWNER login from .env.local
```

Then delete the `ADMIN_PASSWORD` line from `.env.local` so it isn't left lying around.

## 4. Run it on your computer

Open **two** terminals in the project folder:

```bash
# terminal 1 — the API
npm run dev:api

# terminal 2 — the app
npm run dev
```

Open **<http://localhost:5173>**. The public page is there; sign in at
**<http://localhost:5173/login>** with the email + password you set.

## 5. Deploy to Vercel

1. Push this folder to a GitHub repo.
2. In Vercel: **New Project → import the repo**. Framework = Vite (auto).
3. Add **Environment Variables** (Settings → Environment Variables):
   - `DATABASE_URL` = your Neon string
   - `JWT_SECRET` = your long random string
4. Deploy. The public page is `/`, admin is `/admin`.

> You already ran `db:init`, `db:seed` and `admin:create` against Neon in
> step 3, so the live site has your data and your login immediately.

---

## Day-to-day use

- **New contribution**: Admin → Contributions → **+ Add**. Paste the M-Pesa
  message and tap *Read message* to auto-fill the name, amount and code,
  then save. Cash and bank go in the same way.
- **Import a list**: Admin → Contributions → **Import list** (paste a table
  or a stack of M-Pesa messages).
- **Expenditure**: Admin → Expenditure → **+ Add**. The balance updates.
- **Share an update**: Admin → Overview → **Copy for WhatsApp**.
- **Add an admin**: Owner → Admins → **+ Add admin** (you set their password
  and share it with them privately).
- **Edit fund details**: Owner → Settings.

## Notes on scope

- There is **no automatic sync** from M-Pesa/Pochi la Biashara or to
  WhatsApp — those have no open API for this. The app gets you as close as
  possible: paste the M-Pesa SMS to record in one tap, and copy a clean
  summary to paste into the group.
- No money moves through this app. It is a record only.
