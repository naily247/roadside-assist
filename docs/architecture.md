# Initial architecture

## Runtime boundaries

A single repository, two processes. Browser → Vite development proxy → Express REST API → Prisma / parameterised PostGIS SQL → PostgreSQL. Evidence files are kept in a private local directory outside frontend assets; PostgreSQL stores metadata only.

The API has no CORS wildcard. Local writes require the configured Origin. Authentication uses an opaque random session cookie (HttpOnly, SameSite=Strict, local HTTP only), whose hash is persisted in the sessions table. Role checks are applied at router boundaries and ownership checks are applied within provider routes. Guest requests use a different scoped key supplied in an HTTP header. Public booking references alone cannot grant access.

## Data model

| Model        | Responsibility                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| User         | Authenticated vendor owners and administrators; role and login status                                               |
| Session      | Hash of opaque session token, owner and expiry                                                                      |
| Vendor       | Business identity, private registration/contact, verification/account state and review record                       |
| Branch       | Approved service-base coordinates, spatial location, coverage, manual availability, capacity                        |
| Offering     | Enabled service and compatible vehicle categories per base                                                          |
| Evidence     | Private file metadata and category, unique per vendor/category                                                      |
| Booking      | Guest-key hash, separate request hash, chosen branch, minimal contact/location, reference, status and terms version |
| BookingEvent | Status history with optional authenticated actor                                                                    |
| AuditLog     | Selected administrative actions and evidence access                                                                 |

User–Vendor is one-to-one for this release. Vendor–Branch, Branch–Offering, Branch–Booking, Vendor–Evidence, Booking–BookingEvent and User–Session are one-to-many. The Prisma model permits multiple branches, though the initial onboarding UI creates only one. Explicit organisation/staff membership RBAC is a later milestone.

Migration SQL creates the PostGIS extension, geographic point synchronization trigger, GiST index and integrity checks for coordinate ranges, coverage, availability capacity and nonempty vehicle categories. Raw SQL uses bound parameters, never concatenated user values. The Prisma field is optional in the generated client because the spatial column is maintained by SQL; the database enforces presence through a check.

## Matching

Filter by account status, vendor approval, base approval, online state, remaining capacity, enabled offering, matching service and vehicle categories, and coverage. For spatial performance use a global 100 km indexed coarse filter followed by the actual configured coverage radius. The recommended sort is currently nearest eligible service base (stable ties). This is not a route estimate. Operating schedules, technician position, reviews, confidence-adjusted ranking and dynamic dispatch remain pending.

## Booking lifecycle

```text
REQUESTED ── admin confirmation & capacity reserve ──► CONFIRMED
    │                                                     │
    └──────────── guest cancellation ─────────────────────┴──► CANCELLED
```

Requests are created only with a currently eligible provider. At confirmation eligibility is checked again and the reservation is conditional on available capacity. Booking state and capacity are updated in a serializable transaction. Cancelling a confirmed request releases the reservation in the same transaction. Cancellation is safe to replay. Confirmation is terminal for coordination in this milestone (except cancellation); there is no completion/dispatch flow yet.

Guest submission idempotency is scoped to the 256-bit guest key, with a hash of the normalized request. The same key+payload returns the existing reference; changed payload is rejected. Track with a reference plus key or the key alone if the original response was lost. A key expires after seven days; browser tab storage is not a substitute for permanent recovery. Cross-key duplicate detection, OTP, revocation and recovery by verified contact are pending.

## API surface

| Method | Route                                 | Access                                   |
| ------ | ------------------------------------- | ---------------------------------------- |
| GET    | /api/health                           | Public health                            |
| POST   | /api/auth/login                       | Staff/provider                           |
| GET    | /api/auth/me                          | Session                                  |
| POST   | /api/auth/logout                      | Session cleanup                          |
| POST   | /api/vendors/apply                    | Public application                       |
| GET    | /api/vendors/me                       | Vendor owner                             |
| POST   | /api/vendors/me/evidence              | Pending vendor owner                     |
| GET    | /api/vendors/evidence/:id             | Owner/admin                              |
| PATCH  | /api/vendors/me/availability          | Vendor owner                             |
| GET    | /api/vendors/me/bookings              | Vendor owner, confirmed non-contact view |
| GET    | /api/providers                        | Public spatial search                    |
| POST   | /api/bookings                         | Guest key                                |
| GET    | /api/bookings/guest                   | Guest key (lost-response recovery)       |
| GET    | /api/bookings/guest/:reference        | Matching guest key                       |
| POST   | /api/bookings/guest/:reference/cancel | Matching guest key                       |
| GET    | /api/admin/summary                    | Admin                                    |
| GET    | /api/admin/vendors (search, filters, page) | Admin                                 |
| GET    | /api/admin/vendors/:id (private profile) | Admin                                   |
| POST   | /api/admin/vendors/:id/review         | Admin                                    |
| PATCH  | /api/admin/vendors/:id/account        | Admin                                    |
| GET    | /api/admin/bookings                   | Admin; status/from/to query              |
| POST   | /api/admin/bookings/:id/confirm       | Admin                                    |

## Security and operational limitations

Local HTTP only, no live production deployment; secure cookies/TLS and admin MFA need implementation before deployment. Rate limits are per process. No password reset, email/SMS verification, malware scanner, persistent distributed rate limiter, contact OTP, branch staff roles, automatic retention or deletion, audit export, recovery jobs, backup practice or production privacy policies yet. Basic PDF/JPEG/PNG signature checks are _not_ malware detection. Evidence is forced-download, capped at 5 MB, outside public assets. Local evidence files are not included in the archive. Do not use real sensitive data.

The code rejects production mode by design. Actual deployment requires a deliberate release change after the security, operational, commercial and legal gates in the SRS are validated.
