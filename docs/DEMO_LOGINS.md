# Demo logins

Development data only. Never use these credentials in production.

Web app: http://localhost:5173 · API: http://localhost:3000

## Business sign-in (same login page for every type)

Staff sign in with **Business code + Staff code + PIN**. Admins use **Admin login** (email + password).

| Business | Type | Business code | Role | Staff code / PIN | Admin email / password |
|---|---|---|---|---|---|
| Demo Cafe | Restaurant | `demo` | Admin | | `demo@pos.local` / `demo-password-1` |
| | | | Manager | `M1` / `2222` | |
| | | | Cashier | `K1` / `3333` | |
| | | | Captain | `C1` / `1111` | |
| Demo Kirana Store | Kirana | `demo-kirana` | Admin | | `kirana@pos.local` / `demo-password-1` |
| | | | Manager | `M1` / `2222` | |
| | | | Cashier | `K1` / `3333` | |
| Demo Auto Garage | Garage | `demo-garage` | Admin | | `garage@pos.local` / `demo-password-1` |
| | | | Manager | `M1` / `2222` | |
| | | | Cashier | `K1` / `3333` | |

## Super admin

Open `/admin` (or "SwiftHisab team" on the login page).

| Email | Password |
|---|---|
| `admin@swifthisab.local` | `admin-password-1` |

## Creating the demo data

```bash
npm run db:up && npm run db:migrate
npm run dev                                   # API must be running for the seeds
npm run seed                                  # restaurant: demo / Demo Cafe
npm run admin:create -- admin@swifthisab.local "SwiftHisab Admin" admin-password-1
npm run seed:verticals                        # demo-kirana and demo-garage
```

Clients created from the super admin screen get a random temporary admin password, shown once. From a client's page, **Open as admin** opens that business with full access for an hour (logged).

> Staff PIN login is hidden on the login page by default. Set `staffLogin: true` in `src/frontend/src/shared/config.ts` (then rebuild/redeploy) to show it.
