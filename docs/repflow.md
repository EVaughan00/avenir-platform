# RepFlow integration

RepFlow is the system of record for clients, offerings, schedules, bookings, packages, payments and client SMS. This project keeps none of that itself. The API reaches RepFlow through one HTTP client (`apps/api/src/repflow/`) that calls RepFlow's **public booking API v1** (RepFlow `docs/booking-api.md`) and its **lead webhook** (RepFlow `docs/lead-webhook.md`).

## Configuration

| Variable | Meaning |
|---|---|
| `REPFLOW_URL` | RepFlow API origin, e.g. `http://localhost:8811` (the mock) or `http://localhost:8080` (a local RepFlow). |
| `REPFLOW_LOCATION` | The studio's RepFlow location, by slug (`template-studio`) or id. |
| `REPFLOW_APP_KEY` | A booking API key minted with `app_kind: server` (`rfk_…`). Optional: without it the API serves only `/v1/health` and `/v1/leads`, and every other route answers `503 unavailable`. |
| `REPFLOW_LEAD_KEY` | A lead webhook key (`rfl_…`). |

Booking API calls go to `${REPFLOW_URL}/api/public/v1/locations/${REPFLOW_LOCATION}/…`. The server key goes in `X-RepFlow-Key`; RepFlow refuses it on any request carrying an `Origin` header, so it never leaves the backend.

## RepFlow routes used

| RepFlow route | Auth | Used for |
|---|---|---|
| `GET ""` (location root) | server key | `GET /v1/business`, and the studio time zone |
| `GET /offerings` | server key | Appointment types for slots; durations and kinds for bookings |
| `GET /packages` | server key | `GET /v1/offerings` |
| `GET /sessions?start=&end=` | server key | Class sessions in `GET /v1/schedule` |
| `GET /offerings/{id}/slots?start=&end=` | server key | Appointment slots in `GET /v1/schedule` |
| `POST /auth/server-session` | server key | Client access tokens; linking and creating clients |
| `GET /me/bookings?scope=all` | server key + client token | `GET /v1/me/bookings` |
| `POST /me/bookings` | server key + client token | `POST /v1/bookings` |
| `DELETE /me/bookings/{id}` | server key + client token | `DELETE /v1/bookings/:id` |
| `POST /me/checkout` | server key + client token | `POST /v1/checkout` |
| `GET /server/clients?q=` | server key | `GET /v1/admin/clients` |
| `GET /server/clients/{id}` | server key | `Client` everywhere (`/v1/me`, admin), with status and entitlements |
| `GET /server/sessions?start=&end=` | server key | `GET /v1/admin/schedule` |
| `POST /server/clients/{id}/messages` with `channel: "sms"` | server key | `POST /v1/admin/clients/:id/sms` |
| `POST /webhooks/leads` | `Authorization: Bearer rfl_…` | `POST /v1/leads` |

### Dependence on open RepFlow pull requests

| Piece | Needs |
|---|---|
| Server keys, `POST /auth/server-session`, `/server/*` | RepFlow PR #19 (server keys) |
| `POST /me/checkout`, `price_cents` and `currency` on packages, `PAYMENTS_NOT_CONFIGURED` | RepFlow PR #18 (studio payments) |
| Catalog, sessions, slots, `/me/*` bookings, lead webhook | Shipped |

Against a RepFlow without PR #19, deploy without `REPFLOW_APP_KEY`: lead capture works and everything else answers 503. Without PR #18, `GET /v1/offerings` is empty (no package has a price) and checkout fails with `upstream_error`.

## Client sessions

The apps sign in with Firebase; RepFlow never sees a Firebase token. The API acts for a person through a RepFlow **server session**: `POST /auth/server-session { email, first_name, last_name }` returns an access token for the client with that email, creating the client as a lead (`lead_source` `RepFlow: Branded App`) when the email is new.

Linking a Firebase account (`GET /v1/me` with no `users/{uid}` link, or a link to a client RepFlow no longer has):

1. No email on the account: no client.
2. An email Firebase has not verified: no client, and nothing is created. A server session vouches that the caller owns the email, so it would sign the person into whichever client has it.
3. Otherwise the API starts a server session with the email. For a client account it also sends the Firebase display name split into first and last name, so RepFlow creates a lead when nobody has the email. An admin account sends no name and gets no client when RepFlow answers `SIGNUP_REQUIRED`.
4. `ACCOUNT_AMBIGUOUS` (several clients share the email): no client, and the signed-in routes say to ask the studio.
5. Otherwise the API stores `users/{uid}.repflowClientId`.

For `/me` calls the API needs the linked client's access token. Tokens are cached in memory per process, keyed by client id, until one minute before `expires_at`. On a cache miss the API starts a new server session with the email on the client's RepFlow record and checks that it resolves to the same client id; concurrent requests for one client share that session. On a `401 UNAUTHENTICATED` the API drops the token and retries the call once with a new session. Refresh tokens are not stored: they are single-use, and serverless instances sharing one would race.

## Mapping

| Template | RepFlow |
|---|---|
| `Business` | Location root: `name`, `timezone`. `phone` and `email` are `null`; the public API does not expose them, and the site falls back to its own content. |
| `Offering` | A package that is one-time and has `price_cents` (RepFlow checkout refuses recurring packages). `id` is the package id, `price` is `price_cents` and `currency`, `sessions` is `session_credits`, `durationDays` is `validity_days`. |
| `Offering.kind` | Recurring: `membership`. Covers only appointment offerings: `appointment`. Credits and at most 14 days: `intro`. Unlimited credits: `membership`. Otherwise `class_pack`. |
| `Session` (class) | A class session: `title`, `start_at`, `end_at`, staff names joined, `location_room`, `capacity`, `spots_left`. |
| `Session` (appointment) | An open slot of an appointment offering: the offering's title and room, the slot's staff member, `capacity` and `spotsLeft` 1. |
| `Client` | `GET /server/clients/{id}`: the record and its entitlements. |
| `Client.packages` | Entitlements with status `active` that have not ended: `package_id`, `package_name`, `credits_remaining`, `ends_at`. |
| `Client.status` | From the record's `status` (and `active`): `lead` → `lead`; `membership` → `member`; `intro_package` → `trial` when every active package maps to kind `intro`, else `member`; `lapsed` and `inactive`, or `active: false` → `inactive`. |
| `Booking` | A booking view. `endsAt` is the start plus the offering's `duration_minutes`; `kind` is the offering's kind; `status` is `cancelled` for a cancelled booking and `booked` for every other status (`booked`, `waitlisted`, `checked_in`, `no_show`). |
| Admin attendees | Roster bookings with status `booked`, `checked_in` or `no_show`. |

All timestamps go out in ISO 8601 with the studio's UTC offset and no fractional seconds (`2026-12-22T06:00:00-07:00`), since the apps display the offset they receive.

### Session ids

`Session.id` is opaque to the apps and encodes what to send RepFlow:

- `c_<base64url(session_id)>`: a class session, booked with `{ session_id }`.
- `a_<base64url(JSON [offering_id, staff_user_id, start_at])>`: an appointment slot, booked with `{ offering_id, staff_user_id, start_at }`.

`POST /v1/bookings` decodes and validates the id (prefix, base64url round trip, shape, a parseable `start_at`) and answers `400 bad_request` for anything else. A booked appointment becomes a RepFlow session, so its `Booking.sessionId` is a `c_` id for that session, not the slot's `a_` id.

### Admin schedule

RepFlow's roster route covers at most 7 local dates. `GET /v1/admin/schedule` keeps its 31-day range and fetches 7-day pages in parallel. Cancelled sessions are left out. Booked appointments appear as sessions; open slots do not.

## Errors

RepFlow errors are `{ detail, error: { code, message, … } }`. Request validation failures carry only `detail`, a list of `{ msg }`.

| RepFlow | API |
|---|---|
| `FULL`, `ALREADY_BOOKED`, `SLOT_UNAVAILABLE`, `OUTSIDE_BOOKING_WINDOW`, `SESSION_STARTED`, `SESSION_CANCELLED`, `INVALID_STATE`, `ACCOUNT_AMBIGUOUS`, and a refused text (`consent_opt_out`, `suppressed`, `invalid_destination`, `muted`, `no_address`, `no_sender`, `unconfirmed`, `consent_unknown`) | `409 conflict` with RepFlow's message |
| `ENTITLEMENT_REQUIRED` | `409 conflict`: "You need a package that covers this session. Buy one of: …" with the names of the `purchasable_packages` the apps sell (one-time, with a price) |
| `PAYMENTS_NOT_CONFIGURED` | `409 conflict`: "Online payments aren't set up for this studio yet." |
| `*_NOT_FOUND` (not `LOCATION_NOT_FOUND`) | `404 not_found` |
| `INVALID_API_KEY`, `SERVER_KEY_REQUIRED`, `ORIGIN_NOT_ALLOWED`, `LOCATION_NOT_FOUND` | `503 unavailable`, logged: the deployment's key or location is wrong |
| `INVALID_INPUT`, or a 400 or 422 without a code | `400 bad_request` with the message |
| `UNAVAILABLE` | `502 upstream_error` with RepFlow's message |
| Anything else, including `RATE_LIMITED` and no answer within 10 seconds | `502 upstream_error`, logged without the query string |

A `RATE_LIMITED` server session (another request is signing up the same email) is retried once after `retry_after_seconds`.

## Payments

A studio owner connects their own Stripe account in RepFlow (RepFlow `docs/payments.md`). `POST /v1/checkout` asks RepFlow for a hosted checkout for the package with `success_url` and `cancel_url` built from the app's return URL (`docs/api.md`). RepFlow grants the package when Stripe reports the payment, so the next `GET /v1/me` shows it.

## Contract limits

What RepFlow has that the template contract cannot show, or the reverse:

- `GET /v1/admin/clients` without `q`, or with one character, returns no clients: RepFlow searches by at least 2 characters and has no list route.
- `GET /v1/admin/clients/:id` returns bookings from now on (cancelled included), not past ones.
- The template has no waitlist, check-in or no-show statuses; they read as `booked`.
- A signed-in client's booked appointment is not in `GET /v1/schedule`, because RepFlow's public sessions are classes only and the slot is taken. It is in `GET /v1/me/bookings`.
- `Business.phone` and `email` are `null`.
- New clients are created by the server session with `lead_source` `RepFlow: Branded App`, not through the lead webhook.

## Local mock

`tools/repflow-mock` implements the routes above, with RepFlow's shapes and error envelope, in memory on port 8811, seeded from `seed/business.json`. See its README.

## Pointing at a real RepFlow

1. `npm run business:create -- --repflow-dir <path to repflow-live-fastapi> --env local|dev|prod --repflow-url <url>` creates the location, mints the lead key and writes `REPFLOW_URL`, `REPFLOW_LOCATION` and `REPFLOW_LEAD_KEY` into `apps/api/.env`.
2. The location owner mints a server key (RepFlow has no script for it) and sets it as `REPFLOW_APP_KEY`:

   ```http
   POST /api/locations/{location_id}/booking-api-keys
   Authorization: Bearer <owner's Firebase ID token>

   {"label": "Template API", "app_kind": "server"}
   ```
