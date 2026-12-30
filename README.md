# Roadside Assist

Vehicle Breakdown Assistance System — SOURCE_CODE Individual Project

**Version 0.1.0 · Development milestone · Local synthetic demonstration**

A mobile-first web application connecting customers who need breakdown assistance with reviewed service providers. This repository contains the first working vertical slice: provider onboarding, administrator approval, availability and spatial matching, guest requests, manual administrator confirmation and guest tracking/cancellation.

The current implementation is intentionally **not a live roadside assistance service**. All example providers, bookings and evidence are fictitious; do not enter real sensitive documents or personal information.

## Start on macOS (no Docker)

### 1. Install the prerequisites

In Terminal, check your existing tools:

```sh
node -v
npm -v
git --version
brew --version
```

Use Node.js 22.12+ (Node 22 LTS or 24 LTS recommended). If you use nvm, run `nvm install 22` then `nvm use 22`. Do not reinstall Node if your version is already suitable. The project includes a root npm lockfile, so install from the root.

PostgreSQL and PostGIS must be installed and running. A Homebrew setup is:

```sh
brew install postgresql@17 postgis
brew services start postgresql@17
export PATH="$(brew --prefix postgresql@17)/bin:$PATH"
psql --version
```

Homebrew formula compatibility can change. Check `brew info postgis` and `brew info postgresql@17` if your installed PostgreSQL major version differs. If PostGIS extension files are missing, install the PostGIS build for your actual PostgreSQL major version before proceeding. You may use an existing local PostgreSQL instance or a dedicated managed PostgreSQL database with PostGIS enabled instead. Do not run a second service on the same port.

### 2. Create a dedicated local database

Connect as your existing PostgreSQL administrator (on a typical Homebrew installation this is your macOS username):

```sh
psql postgres
```

At the PostgreSQL prompt, execute the following once. Choose your own local password; the example is for a disposable database.

```sql
CREATE ROLE roadside LOGIN PASSWORD 'roadside_local';
CREATE DATABASE roadside_assist OWNER roadside;
\c roadside_assist
CREATE EXTENSION IF NOT EXISTS postgis;
SELECT postgis_full_version();
\q
```

If the role or database already exists, use your existing dedicated setup rather than dropping data. The extension must be enabled by an authorised database administrator. The migration creates it if missing and the migration account has the required privileges. Local passwords containing special URL characters must be percent-encoded in the connection URL.

### 3. Extract and open

Extract the archive and open the **roadside-assist** folder in VS Code. In its integrated terminal:

```sh
npm ci
cp backend/.env.example backend/.env
```

Edit `backend/.env` in VS Code. Ensure `DATABASE_URL` uses the database credentials you created. Keep `DEMO_MODE=true`. Set two different local demo passwords with at least 12 characters (up to 72 UTF-8 bytes).

```dotenv
DATABASE_URL="postgresql://roadside:roadside_local@localhost:5432/roadside_assist?schema=public"
PORT=4000
APP_ORIGIN=http://127.0.0.1:5173
DEMO_MODE=true
DEMO_ADMIN_EMAIL=admin@roadside.test
DEMO_ADMIN_PASSWORD="replace-with-a-unique-admin-password"
DEMO_VENDOR_PASSWORD="replace-with-a-different-vendor-password"
UPLOAD_DIR=storage/evidence
```

The passwords above are placeholders, not shipped credentials. The actual `.env` is intentionally not included or committed.

### 4. Prepare the database and start

```sh
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Open **http://127.0.0.1:5173**. Use this exact host because the API validates the application origin. Vite proxies `/api` to Express on port 4000. Both servers bind to loopback only.

If you change the API port, also change the target in `frontend/vite.config.ts`. If you change the frontend port/host, update `APP_ORIGIN` to match. For the local health endpoint, visit http://127.0.0.1:4000/api/health (expects an active database connection).

### Demo accounts

| Role          | Email                                            | Password                  |
| ------------- | ------------------------------------------------ | ------------------------- |
| Administrator | `admin@roadside.test` (or your configured email) | Your DEMO_ADMIN_PASSWORD  |
| Vendor        | `central@roadside.test` (Kandy)                  | Your DEMO_VENDOR_PASSWORD |
| Vendor        | `city@roadside.test` (Colombo)                   | Your DEMO_VENDOR_PASSWORD |
| Vendor        | `metro@roadside.test` (Nugegoda)                 | Your DEMO_VENDOR_PASSWORD |
| Vendor        | `hill@roadside.test` (Peradeniya)                | Your DEMO_VENDOR_PASSWORD |

Seeded providers use synthetic approvals to make demo matching immediately available. Seed is idempotent with respect to existing email accounts and will not reset their passwords or operational state. If you change passwords after the first seed, use your original credentials or a fresh disposable database. No destructive reset command is included.

## What is working

- Guest assistance workflow without mandatory customer registration.
- Leaflet map pin, GPS where available, explicit location confirmation, manual latitude/longitude and landmark.
- Search with PostgreSQL/PostGIS geographic coverage, service/vehicle eligibility and actual base availability/capacity; nearest/default and alphabetical sorting.
- Public vendor registration and role-protected workspace, duplicate normalized registration prevention, private evidence uploads/downloads and manual review.
- Separate verification, account, branch approval and availability; provider must go online after review.
- Administrator analytics, paginated provider directory with search and filters, private provider profiles, audited verification decisions and active/inactive/suspended account controls, booking list, date-range/status filters and explicit confirmation.
- Private 256-bit guest access keys (only SHA-256 hash stored on server), stable reference, replay-safe submission using the same key, key-based tracking and pre-dispatch cancellation.
- Transactional capacity reservation/release when administrator confirms/cancels and constraints protecting capacity.
- Database-backed session cookies, bcrypt password hashing, role/resource checks, server input validation, same-origin write restriction, request throttling, structured errors and selected audit records.

## Project structure

```text
roadside-assist/
├── frontend/
│   ├── src/
│   │   ├── components/      Shared navigation, map and UI elements
│   │   ├── lib/             API client, auth context, domain types
│   │   ├── pages/           Customer, tracking, provider, admin screens
│   │   ├── App.tsx          Routes and role boundaries
│   │   └── styles.css       Shared responsive design system
│   └── vite.config.ts
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma    Relational data model
│   │   ├── migrations/      Versioned PostgreSQL + PostGIS SQL
│   │   └── seed.ts          Explicit synthetic records
│   ├── src/
│   │   ├── config/           Environment validation
│   │   ├── lib/              DB, tokens, input validation, errors
│   │   ├── middleware/       Session/role guards, error handler
│   │   ├── modules/          Auth, vendors, discovery, bookings, admin
│   │   ├── app.ts            Express assembly
│   │   └── server.ts         Process entry point
│   ├── tests/
│   └── .env.example
├── docs/
├── package.json
└── package-lock.json
```

Standard npm workspaces coordinate the two packages. No Docker, downloaded node_modules, actual credentials, database dump, uploaded evidence or runtime build output is included.

## Commands

| Command              | Purpose                                        |
| -------------------- | ---------------------------------------------- |
| `npm run dev`        | Run API and frontend together                  |
| `npm run typecheck`  | Validate both TypeScript projects              |
| `npm run build`      | Compile API and build Vite assets              |
| `npm test`           | Run backend unit checks                        |
| `npm run db:migrate` | Apply committed migrations                     |
| `npm run db:seed`    | Insert synthetic demo accounts/providers       |
| `npm run db:studio`  | Inspect local DB in Prisma Studio (local only) |

See [development validation](docs/validation.md) for checks and limitations. See [presentation walkthrough](docs/demo.md) for the recommended demonstration, [architecture](docs/architecture.md) for data/API boundaries and [milestone scope](docs/milestone-01.md) for the requirement coverage and remaining work.

## Troubleshooting

- **P1001**: ensure the PostgreSQL service is running, the host/port in DATABASE_URL is correct and your database is reachable.
- **P1010 or authentication errors**: verify role, database ownership, password and connection URL escaping.
- **PostGIS missing**: run `SELECT postgis_full_version();` in the intended database. Install the extension for your PostgreSQL version and enable it with an authorised role.
- **403 origin**: open the exact address `http://127.0.0.1:5173`, not a different host/port. Check APP_ORIGIN.
- **No providers**: seed successfully, choose sample Colombo or Kandy, select Battery + Car, confirm your location. Check administrator approval, account status, coverage, offering, online state and capacity.
- **Map blank**: tiles need internet connectivity. Coordinate input and matching still work without tiles. Tile service terms and production provider selection are pending.
- **Admin sign-in fails after changing seed passwords**: seed does not overwrite existing passwords.
- **Port in use**: stop the other local process or change both server and proxy configuration consistently.

## Development boundaries

This starter implements no technician dispatch, quotation approval, payment gateway, cash collection, commission ledger, invoice, refunds, settlements, rating/reviews or emergency-response integration. Confirmation is acceptance for coordination only, not a promise of service or arrival. The application blocks production mode until the formal release gates are completed. It is a local preview, not production-ready.
