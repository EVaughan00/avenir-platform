# RepFlow integration

RepFlow is the system of record for clients, bookings (classes and appointments), offerings and packages, payments, and client SMS. This project keeps none of that itself. The API reaches RepFlow through one HTTP client (`apps/api/src/repflow/`), configured with:

| Variable | Meaning |
|---|---|
| `REPFLOW_URL` | RepFlow API base, e.g. `http://localhost:8811` (the mock) or `http://localhost:8080` (a local RepFlow) |
| `REPFLOW_KEY` | The studio's integration key, `rfl_<key_id>_<secret>`. One key belongs to one studio and decides which studio every call acts on. |

## Endpoints

All requests send `Authorization: Bearer <REPFLOW_KEY>`. Fields are snake_case, as in RepFlow.

| Method | Path | Status in RepFlow |
|---|---|---|
| POST | `/webhooks/leads` | **Live.** See RepFlow `docs/lead-webhook.md`. Returns `{ client_id, created }`. |
| GET | `/api/integrations/v1/studio` | Proposed |
| GET | `/api/integrations/v1/offerings` | Proposed |
| GET | `/api/integrations/v1/schedule?from=&to=` | Proposed |
| GET | `/api/integrations/v1/clients?email=&phone=&q=` | Proposed |
| GET | `/api/integrations/v1/clients/{client_id}` | Proposed |
| GET | `/api/integrations/v1/clients/{client_id}/bookings` | Proposed |
| POST | `/api/integrations/v1/bookings` `{ client_id, session_id }` | Proposed |
| DELETE | `/api/integrations/v1/bookings/{booking_id}` | Proposed |
| GET | `/api/integrations/v1/sessions/{session_id}/attendees` | Proposed |
| POST | `/api/integrations/v1/checkout` `{ client_id, offering_id, success_url, cancel_url }` | In review (RepFlow `feat/studio-payments`) |
| POST | `/api/integrations/v1/clients/{client_id}/messages` `{ channel: "sms", body }` | Proposed |

The proposed routes are the booking-app integration surface RepFlow needs to expose. RepFlow's existing booking and package routes are staff-only (Firebase session) and Mindbody-backed. The integration routes take the same `rfl_` key as the lead webhook and delegate to the studio's CRM (`mindbody` or `internal`).

### Shapes

```jsonc
// GET /studio
{ "id": "…", "name": "…", "timezone": "America/Denver", "phone": "+1…", "email": "…" }

// GET /offerings
{ "offerings": [{ "id": "…", "name": "…", "kind": "intro|class_pack|membership|appointment",
  "description": "…", "price_cents": 2900, "currency": "usd", "sessions": 10, "duration_days": 30 }] }

// GET /schedule
{ "sessions": [{ "id": "…", "kind": "class|appointment", "name": "…", "starts_at": "…", "ends_at": "…",
  "staff_name": "…", "location": "…", "capacity": 12, "booked": 4 }] }

// GET /clients, GET /clients/{id}
{ "clients": [{ "id": "…", "first_name": "…", "last_name": "…", "email": "…", "phone": "+1…",
  "status": "lead|trial|member|inactive",
  "packages": [{ "offering_id": "…", "name": "…", "remaining_sessions": 8, "expires_at": "…" }] }] }

// GET /clients/{id}/bookings, POST /bookings
{ "id": "…", "session_id": "…", "kind": "class", "name": "…", "starts_at": "…", "ends_at": "…", "status": "booked|cancelled" }

// POST /checkout  (409 { "detail": "payments_not_configured" } when the studio has no processor)
{ "checkout_id": "…", "url": "https://checkout.stripe.com/…" }

// GET /sessions/{id}/attendees
{ "attendees": [{ "client_id": "…", "name": "…" }] }
```

Errors follow FastAPI: `{ "detail": "…" }` with 404 (unknown id), 409 (full or already booked), 422 (invalid body).

## Payments

A studio owner connects their own processor under Settings → Payments in RepFlow by pasting a restricted Stripe key. RepFlow verifies it and registers its own webhook on that Stripe account. From then on RepFlow creates checkouts for the studio's offerings, receives the paid events, records each sale and grants the package. See RepFlow `docs/payments.md`.

## Local mock

`tools/repflow-mock` implements every endpoint above in memory on port 8811, seeded from `seed/business.json`. It accepts any key that starts with `rfl_`. Texts are written to an outbox instead of sent (`GET /dev/outbox`). Checkout returns the mock's own test payment page, whose Pay button grants the package. Restarting it resets the data.

## Pointing at a real RepFlow

1. Create the studio and its key in RepFlow with `npm run business:create -- --repflow-dir <path to repflow-live-fastapi> --env local` (see the root README).
2. Set `REPFLOW_URL` and `REPFLOW_KEY` in `apps/api/.env`.

Until RepFlow ships the proposed routes, lead capture and checkout are the parts that work against it.
