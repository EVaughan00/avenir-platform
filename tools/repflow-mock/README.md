# RepFlow mock

An in-memory subset of RepFlow's public booking API v1, lead webhook and app connection requests, with the same routes, shapes and error envelope (`{ detail, error: { code, message } }`), so the API runs locally without a real RepFlow. `docs/repflow.md` lists the routes the API uses; this mock serves exactly those.

```bash
npm run dev -w @template/repflow-mock   # http://localhost:8811
```

- Base `/api/public/v1/locations/template-studio` (the slug or the location id from `seed/business.json`).
- Requires `X-RepFlow-Key` starting `rfk_`; every key acts as a server key, so a request with an `Origin` header is refused. `/me` routes also need a client token from `POST /auth/server-session`. The lead webhook needs `Authorization: Bearer rfl_…`.
- Loads `seed/business.json` at startup, with its staff and roles. Restarting resets bookings, clients, purchases, texts and account links; run `npm run seed` again to link the demo accounts.
- Materializes class sessions from the offerings' weekly rules for the week behind and about six weeks ahead of today, in the location's time zone. Appointment slots come from staff availability, minus sessions the staff member already has.
- Enforces the booking rules the template relies on: the booking window (open 30 days ahead, closed at the start), `ALREADY_BOOKED`, `FULL`, `SLOT_UNAVAILABLE`, `ENTITLEMENT_REQUIRED` with `purchasable_packages`, credits used and refunded on cancel before the cutoff, and `SESSION_STARTED` when cancelling after the start.
- `POST /me/checkout` returns a link to the mock's test payment page (`/checkout/{id}`). Pay grants the package as an entitlement with the checkout's id, as a one-time purchase, a membership or installments, and redirects to `success_url`; Cancel links to `cancel_url`. Set `location.payments_connected` to `false` to get `PAYMENTS_NOT_CONFIGURED`.
- `POST /me/payment-portal` returns a stand-in for the processor's card page.
- `X-RepFlow-Staff` names the staff member a text, link code or package change is from, whose role must allow it.
- Requests from `npm run repflow:connect` wait at `/dev/app-connections`, with buttons to approve and decline them.
- Texts go to an outbox instead of a phone: `GET /dev/outbox`.

Not implemented: one-time-code sign-in, refresh, waitlists, recurring credit periods and the staff calendar API.

`src/app.ts` exports `createApp(seed?)`, which tests can call in-process with `app.request(...)`.
