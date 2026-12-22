# RepFlow mock

An in-memory stand-in for the RepFlow endpoints in `docs/repflow.md`, so the API runs locally without a real RepFlow.

```bash
npm run dev -w @template/repflow-mock   # http://localhost:8811
```

- Loads `seed/business.json` at startup. Restarting resets bookings, leads, checkouts and texts.
- Accepts any `Authorization: Bearer rfl_…` key.
- Builds the schedule from the seed's weekly class and appointment templates for the week behind and five weeks ahead of today, in the studio's timezone. Appointments hold one person.
- Booking a full session or one the client already holds returns 409.
- `POST /api/integrations/v1/checkout` returns a link to the mock's own test payment page (`/checkout/{id}`). Pressing Pay grants the offering's package to the client and redirects to `success_url`.
- Texts go to an outbox instead of a phone: `GET /dev/outbox`.

`src/app.ts` exports `createApp()`, which tests can call in-process with `app.request(...)`.
