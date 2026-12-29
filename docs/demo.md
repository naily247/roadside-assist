# Presentation walkthrough

Start with a clean seeded local database. Use only fictitious names, sample data and files. For a short demonstration, show the customer workflow first, then the administrator and provider sides.

## A. Location matching and guest request

1. Open http://127.0.0.1:5173 and select **Kandy** (or **Colombo**) under sample locations.
2. Choose **Battery & jump start** and **Car**. Confirm the selected location with the checkbox.
3. Select **Find available providers**. The result list is backed by PostGIS SQL, not hard-coded UI cards. Change sorting to nearest or Name A–Z. Distance means straight-line distance from the service base.
4. Choose a specific eligible provider or let quick assistance select the nearest. Enter a fictitious name (e.g. Demo Driver) and a placeholder number (e.g. 0000000000). Read and accept the demo request notice, then submit.
5. The tracking page displays a unique reference, **REQUESTED** status and history. Copy the private access key and reference. No customer login was required.
6. Sign in as administrator using the configured admin email/password. Open **Bookings**, filter by REQUESTED or the relevant UTC date, and confirm the request with a reason. A capacity slot is reserved.
7. Return to **Track request** and select **Check status**. Status changes to CONFIRMED. This is only request confirmation; no dispatch has occurred.
8. Sign out, sign in as the selected demo provider and inspect confirmed requests. Contact and precise incident location are not exposed before assignment. Sign out and cancel the request from the tracking page. The slot is released.

## B. Provider onboarding and eligibility

1. Sign out and open **Join as provider**. Create an application with a new fictitious email and registration number. Set a plausible demo service-base coordinate (use Kandy if desired), service coverage and compatible vehicle categories.
2. Sign in with the newly registered account. It starts with PENDING verification, INACTIVE vendor account and OFFLINE branch. Trying to go online is blocked.
3. Upload two **synthetic** PDF or PNG/JPEG samples: one representative identity, one business registration. Two labelled PNG fixtures are included in docs/sample-evidence/ for this walkthrough. Genuine ID cards must not be used.
4. Sign in as administrator. Download each file if needed, review the profile and approve using the sample-review attestation and reason. Both evidence types are required for approval. Rejected applications remain ineligible.
5. Sign in as the applicant again. The approved branch begins OFFLINE. Set it ONLINE. In customer search, use the matching service/vehicle/location.
6. Demonstrate that deactivation (when no confirmed requests reserve capacity) removes the provider from results. Re-activation still requires going online again.

## C. Talking points

- Three distinct user experiences in a shared React application and an Express API.
- Two mandatory control gates: vendor review and eligibility filtering before ranking.
- PostgreSQL relational integrity and PostGIS coverage queries with a GiST index.
- Database-backed sessions, resource-level access, private evidence, guest access without customer accounts.
- Booking request lifecycle is deliberately smaller than the complete SRS; confirmation is not dispatch.
- Explicit scope for the next milestones: invitation-based onboarding, contact verification, branch/staff roles, technician assignment, quotations, payments, commission settlement, reviews and live tracking.

## Avoid during presentation

Do not claim live GPS tracking, real vendor verification, ratings, a payment gateway, commission accounting or emergency dispatch. This is a working early foundation using synthetic data. Be clear about the exact features demonstrated.

## Smoke test (optional)

With the local demo API running and freshly seeded data:

```sh
node backend/tests/smoke.mjs
```

The script reads demo credentials from backend/.env (or inherited environment). It creates synthetic test records, uploads sample test bytes, confirms and cancels a request, and deactivates the synthetic test provider. Run against a disposable demonstration database only. It never clears real data.
