# Development validation

Test date: 30 December 2026. Version 0.1.0.

The checks below were executed against the starter, using a disposable synthetic dataset. They are not a production acceptance sign-off.

| Check                                                                                                   | Result                                   |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Fresh dependency install with root npm lockfile (npm ci)                                                | Passed                                   |
| Prisma client generation, backend TypeScript compile, frontend TypeScript and Vite production build     | Passed                                   |
| Five automated unit checks                                                                              | Passed (5/5)                             |
| Initial migration via Prisma migrate deploy with PostGIS                                                | Passed                                   |
| Synthetic account/provider seeding                                                                      | Passed                                   |
| Root npm run dev; API and web health                                                                    | Passed                                   |
| API smoke workflow (backend/tests/smoke.mjs)                                                            | Passed                                   |
| Chromium desktop: location confirmation, nearby search, quick assistance, guest submission and tracking | Passed                                   |
| Chromium desktop: administrator login and bookings view                                                 | Passed                                   |
| Chromium mobile (390 px viewport): home layout, no horizontal overflow                                  | Passed                                   |
| npm audit of resolved dependency lockfile                                                               | No vulnerabilities reported at test time |

## Test environment and qualifications

Node 24.24.0, npm 11.21.3, Linux, Chromium. Database-backed tests used a disposable embedded PostgreSQL-compatible PGlite instance with its experimental PostGIS extension and PostgreSQL protocol socket; actual Prisma migrations and spatial SQL were executed against it. This validation did not use a mock API or fake UI results. Native macOS PostgreSQL/PostGIS setup and multi-connection concurrency still require verification on the target machine. The browser tests deliberately blocked external tile requests to verify the map's offline fallback; live tiles, device GPS permission and route accuracy were not established.

The smoke script covers role/unauthenticated denial, invalid origin, password login, normalized duplicate registration, pending-provider eligibility, evidence category requirements, restricted evidence access, manual review, availability, spatial/vehicle filtering, guest key scoping, lost-response recovery, idempotency, manual booking confirmation, capacity exhaustion, replay rejection, disabling a provider with a reservation, restricted vendor booking information, cancellation and reservation release, deactivation and logout.

## Dependency maintenance

Prisma Client and CLI are pinned together at 6.19.0. The root lockfile uses narrow, explicit npm overrides within Prisma's configuration dependencies (deepmerge-ts 8.0.3 and effect 3.22.1) to resolve advisories reported on the previous resolved versions. The fresh install, Prisma client generation, migration, seed and smoke workflow passed after the override. Reassess these overrides when upgrading Prisma; do not force-upgrade or remove them without running the regression suite. The clean audit is a point-in-time dependency check, not proof of application security.

## Still required

Native PostgreSQL integration test on macOS, multi-client race and concurrency tests, device GPS, authenticated file scanning and complete access-control review, scheduler/dispatch lifecycle, cancellation/refund policy, communication/payment integrations, broader accessibility testing and the SRS acceptance matrix remain pending.
