# Salloum Pro Gym Web POS

Multi-tenant web POS for gyms — ported from the desktop **Salloum Pro Gym POS** (WPF / SQLite) to a modern website.

## Stack

- **Next.js** (App Router) + **TypeScript**
- **Tailwind CSS**
- **PostgreSQL** + **Prisma**
- **Auth.js (NextAuth v5)** credentials login

## Multi-account model

| Level | Meaning |
|-------|---------|
| **Platform (Salloum)** | `isPlatform` account that can create many tenant gyms |
| **Tenant account** | One gym/business with fully isolated POS data |
| **Users** | Staff belonging to one account; each account admin can create its own users |

Login uses **username + password** only (usernames are globally unique).

## Modules (ported)

- Login
- Home (dashboard)
- Customers (+ detail)
- Subscriptions (membership plans)
- Items
- Services
- Accounting (receipts, suppliers, expenses, cash drawer)
- Settings (store profile + users)
- Platform → Tenant accounts

## Setup

1. Copy env file and set PostgreSQL + auth secret:

```powershell
Copy-Item .env.example .env
```

2. Ensure PostgreSQL is running, then install dependencies:

```powershell
npm install
```

3. Create schema and seed:

```powershell
npx prisma db push
npm run db:seed
```

(`docker-compose.yml` is included if you prefer Postgres via Docker.)

4. Run:

```powershell
npm run dev
```

Open [http://localhost:3001](http://localhost:3001) (or the port shown by `npm run dev`).

### Seeded logins

| Username | Password | Notes |
|----------|----------|-------|
| `admin` | `Admin@123` | Platform (Salloum) — can create tenant accounts |
| `demoadmin` | `Admin@123` | Demo gym with sample catalog |

## Project layout

```
prisma/          Schema + seed
src/app/login    Sign-in
src/app/app/*    Tenant POS pages
src/app/platform Tenant account admin (Salloum)
src/app/actions  Server mutations
src/lib          Auth, Prisma, permissions
```

## Notes

- Every business table is scoped by `accountId` for tenant isolation.
- Desktop machine-binding / local SQLite backup paths are not used on the web; tenant isolation replaces the single offline store.
- Checkout cart / held invoices / purchases / reports can be extended on the same schema (tables already included).
