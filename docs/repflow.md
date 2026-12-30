# RepFlow integration

RepFlow is the system of record for clients, offerings, schedules, bookings, packages, payments and client SMS. This project keeps none of that itself. The API reaches RepFlow through one HTTP client (`apps/api/src/repflow/`) that calls RepFlow's **public booking API v1** (RepFlow `docs/client-app-api.md`) and its **lead webhook** (RepFlow `docs/lead-webhook.md`).

## Configuration

| Variable | Meaning |
|---|---|
| `REPFLOW_URL` | RepFlow API origin, e.g. `http://localhost:8811` (the mock) or `http://localhost:8080` (a local RepFlow). |
| `REPFLOW_LOCATION` | The studio's RepFlow location, by slug (`template-studio`) or id. |
| `REPFLOW_APP_KEY` | A booking API key minted with `app_kind: server` (`rfk_…`). Optional: without it the API serves only `/v1/health`, `/v1/leads` and the blog, and every other route answers `503 unavailable`. |
| `REPFLOW_LEAD_KEY` | A lead webhook key (`rfl_…`). |

Booking API calls go to `${REPFLOW_URL}/api/public/v1/locations/${REPFLOW_LOCATION}/…`. The server key goes in `X-RepFlow-Key`; RepFlow refuses it on any request carrying an `Origin` header, so it never leaves the backend.

`npm run repflow:connect` writes all four (see Connecting a real RepFlow).

### Scopes

A server key can do what its connected app's scopes allow. The API needs:

| Scope | For |
|---|---|
| `clients:sign_in` | Acting as a client to book and pay |
| `clients:read` | Client search and detail |
| `clients:write` | The lead webhook key, and erasing a client who closes their account and never bought or booked |
| `links:write` | Linking accounts, personal links |
| `messages:write` | Texts from the staff area |
| `bookings:read` | The roster |
| `packages:read`, `packages:write` | The package editor |
| `purchases:write` | Canceling or keeping a membership |
| `staff:read` | The team and what each role allows |

A route whose scope is missing answers `503 unavailable`, and the API logs `SCOPE_REQUIRED`.

## RepFlow routes used

| RepFlow route | Auth | Used for |
|---|---|---|
| `GET ""` (location root) | server key | `GET /v1/business`, and the studio time zone |
| `GET /offerings` | server key | Appointment types for slots; durations and kinds for bookings |
| `GET /packages` | server key | `GET /v1/offerings` |
| `GET /sessions?start=&end=` | server key | Class sessions in `GET /v1/schedule` |
| `GET /offerings/{id}/slots?start=&end=` | server key | Appointment slots in `GET /v1/schedule` |
| `POST /auth/server-session` | server key | Client access tokens |
| `POST /server/links`, `DELETE /server/links/{person}/{uid}` | server key | Linking accounts to clients and staff |
| `POST /server/link-codes` | server key | Personal links |
| `GET /me/bookings?scope=all` | server key + client token | `GET /v1/me/bookings` |
| `POST /me/bookings` | server key + client token | `POST /v1/bookings` |
| `DELETE /me/bookings/{id}` | server key + client token | `DELETE /v1/bookings/:id`, `DELETE /v1/me` |
| `POST /me/checkout` | server key + client token | `POST /v1/checkout` |
| `POST /me/payment-portal` | server key + client token | `POST /v1/me/payment-portal` |
| `GET /server/clients?q=` | server key | `GET /v1/admin/clients` |
| `GET /server/clients/{id}` | server key | `Client` everywhere (`/v1/me`, staff area), with status, entitlements and membership |
| `DELETE /server/clients/{id}` | server key | `DELETE /v1/me` |
| `PATCH /server/clients/{id}/entitlements/{id}` | server key | `PATCH /v1/me/packages/:id`, `DELETE /v1/me` |
| `GET /server/staff`, `GET /server/staff/{id}` | server key | `GET /v1/admin/team`, and what a staff member can open |
| `GET /server/packages`, `POST`, `PATCH /{id}` | server key | `/v1/admin/packages` |
| `GET /server/sessions?start=&end=` | server key | `GET /v1/admin/schedule` |
| `POST /server/clients/{id}/messages` with `channel: "sms"` | server key | `POST /v1/admin/clients/:id/sms` |
| `POST /webhooks/leads` | `Authorization: Bearer rfl_…` | `POST /v1/leads` |

Texts, personal links and package changes made by staff carry `X-RepFlow-Staff` with their RepFlow id. RepFlow records them as the author and checks their permission. An admin who is not on the team acts as the app.

## Account links

RepFlow never sees a Firebase token. `POST /server/links` names the account by its Firebase uid (`external_user_id`) and says whether it is asked as a `client` or `staff`. The API sends an email only when Firebase has verified it, because RepFlow links whoever has that email.

- `linked` and `created` name the person. With `create`, RepFlow makes a lead when nobody has the email.
- `needs_confirmation` means RepFlow could not tell. The account waits as `needs_help`.
- `not_found` means nobody matched.

`users/{uid}` keeps the last answer: `clientLink`, `repflowClientId`, `staffLink`, `repflowStaffId`, and when an account without a link was last tried. It is tried again after 15 minutes. A link is checked with RepFlow at most once a minute per API instance, so one removed or moved there takes effect here. A link that staff removed is not made again by email; it takes a personal link, staff choosing the client, or a link made in RepFlow.

RepFlow answers a link code with the link an account already has. To move an account, the API removes that link and tries the code again. Meanwhile `users/{uid}` keeps the person's id with no `clientLink` (or `staffLink`), which makes the next request link the account to that id. An attempt that stops halfway therefore gives the old link back.

### Client tokens

`/me` calls need the client's access token, from `POST /auth/server-session { client_id }`. Tokens are cached in memory per process until one minute before `expires_at`, and concurrent requests for one client share a session. On a `401 UNAUTHENTICATED` the API drops the token and retries the call once with a new session. Refresh tokens are not stored: they are single-use, and serverless instances sharing one would race.

## Mapping

| Template | RepFlow |
|---|---|
| `Business` | Location root: `name`, `timezone`. `phone` and `email` are `null`; the public API does not expose them, and the site falls back to its own content. |
| `Offering` | A package with `price_cents`. `id` is the package id, `price` is `price_cents` and `currency`, `interval` is `recurring_interval`, `paymentPlan` is `payment_plan`, `sessions` is `session_credits`, `durationDays` is `validity_days`. |
| `Offering.kind` | Recurring: `membership`. Covers only appointment offerings: `appointment`. Credits and at most 14 days: `intro`. Unlimited credits: `membership`. Otherwise `class_pack`. |
| `Session` (class) | A class session: `title`, `start_at`, `end_at`, staff names joined, `location_room`, `capacity`, `spots_left`. |
| `Session` (appointment) | An open slot of an appointment offering: the offering's title and room, the slot's staff member, `capacity` and `spotsLeft` 1. |
| `Client` | `GET /server/clients/{id}`: the record and its entitlements. |
| `Client.packages` | Entitlements with status `active` that have not ended: `id`, `package_id`, `package_name`, `credits_remaining`, `ends_at`. `renews` and `renewsAt` come from `plan_cancel_at_period_end` and `plan_period_end` while the plan is being charged. |
| `Client.membership` | The record's `membership`, without its notes for staff. |
| `AdminPackage.onlineSale` | `sync.state`, with `synced` as `ready`. No price: `no_price`. `show_price: false`: `hidden_price`, since `GET /packages` leaves such a price out. No `sync`: `off`. |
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
| `FULL`, `ALREADY_BOOKED`, `SLOT_UNAVAILABLE`, `OUTSIDE_BOOKING_WINDOW`, `SESSION_STARTED`, `SESSION_CANCELLED`, `INVALID_STATE`, `ALREADY_OWNED`, `PACKAGE_CHANGED`, `PACKAGE_NOT_FOR_SALE`, `PLAN_NOT_AVAILABLE`, `PORTAL_NOT_OFFERED`, `CLIENT_HAS_HISTORY`, and a refused text (`consent_opt_out`, `suppressed`, `invalid_destination`, `muted`, `no_address`, `no_sender`, `unconfirmed`, `consent_unknown`) | `409 conflict` with RepFlow's message |
| `ENTITLEMENT_REQUIRED` | `409 conflict`: "You need a package that covers this session. Buy one of: …" with the names of the `purchasable_packages` the apps sell |
| `PAYMENTS_NOT_CONFIGURED` | `409 conflict`: "Online payments aren't set up for this studio yet." |
| `*_NOT_FOUND` (not `LOCATION_NOT_FOUND`) | `404 not_found` |
| `STAFF_NOT_ALLOWED` | `403 forbidden` |
| `INVALID_API_KEY`, `SERVER_KEY_REQUIRED`, `SCOPE_REQUIRED`, `ORIGIN_NOT_ALLOWED`, `LOCATION_NOT_FOUND`, `LOCATION_INACTIVE` | `503 unavailable`, logged: the deployment's key, scopes or location are wrong |
| `INVALID_INPUT`, or a 400 or 422 without a code | `400 bad_request` with the message |
| `RATE_LIMITED` | `503 unavailable`: "Too many tries. Wait 15 minutes and try again." |
| `UNAVAILABLE` | `502 upstream_error` with RepFlow's message |
| Anything else, including no answer within 10 seconds | `502 upstream_error`, logged without the query string |

## Payments

A studio owner connects their own Stripe account in RepFlow (RepFlow `docs/payments.md`). `POST /v1/checkout` asks RepFlow for a hosted checkout for the package with `success_url` and `cancel_url` built from the app's return URL (`docs/api.md`). RepFlow grants the package, under the checkout's id, when Stripe reports the payment. Memberships and payment plans are charged by Stripe; `POST /me/payment-portal` gives its page for changing the card.

## Contract limits

What RepFlow has that the template contract cannot show, or the reverse:

- `GET /v1/admin/clients` without `q`, or with one character, returns no clients: RepFlow searches by at least 2 characters and has no list route.
- `GET /v1/admin/clients/:id` returns bookings from now on (cancelled included), not past ones.
- The template has no waitlist, check-in or no-show statuses; they read as `booked`.
- A signed-in client's booked appointment is not in `GET /v1/schedule`, because RepFlow's public sessions are classes only and the slot is taken. It is in `GET /v1/me/bookings`.
- `Business.phone` and `email` are `null`.
- Roles are created and edited in RepFlow. Its server API only reads the team.

## Local mock

`tools/repflow-mock` implements the routes above, with RepFlow's shapes and error envelope, in memory on port 8811, seeded from `seed/business.json`. See its README.

## Connecting a real RepFlow

`npm run repflow:connect -- --url <repflow> --web-url <web app>` asks for the scopes above through RepFlow's connection requests (RepFlow `docs/app-connections.md`), waits for a RepFlow admin to approve, and writes the four variables to `apps/api/.env`. The open request and its claim token are kept in `.repflow-connection.json`, which git ignores, until the keys arrive.

Without connection requests, someone with the location's apps permission does it in the RepFlow dashboard:

1. Add a connected app with the scopes above and the landing page `<web app>/link`.
2. Create a server key for it: `REPFLOW_APP_KEY`.
3. Ask a RepFlow admin for a lead webhook key: `REPFLOW_LEAD_KEY`.

If the keys are lost, create a new server key on the same connected app and ask a RepFlow admin for a new lead webhook key. Account links belong to the app, so a second app starts with none.
