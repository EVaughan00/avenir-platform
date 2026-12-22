# Architecture

## Components

| Component | Path | Role |
|---|---|---|
| Marketing site | `apps/site` | Public pages and lead forms. Calls the public API routes. |
| Web app | `apps/web` | Client accounts (schedule, bookings, purchases) and the admin area. |
| iOS and Android apps | `apps/ios`, `apps/android` | Client accounts on mobile. |
| API | `apps/api` | Hono on Vercel. The only backend the clients talk to (`docs/api.md`). |
| RepFlow | separate FastAPI service | The studio's CRM (`docs/repflow.md`). Locally replaced by `tools/repflow-mock`. |
| Firebase | Auth and Firestore | Sign-in (Google, Apple, email and password) and the API's account links. |
| Payment processor | Stripe, connected per studio in RepFlow | Hosted checkout pages and card handling. |

## Data ownership

| Data | Owner |
|---|---|
| Clients, leads, offerings, packages, schedule, bookings, SMS | RepFlow |
| Sales records and package grants | RepFlow, from the processor's paid events |
| Card details and processor keys | The payment processor and RepFlow. The template never sees either. |
| Sign-in identities and the `role` claim | Firebase Auth |
| The link from a Firebase account to a RepFlow client (`users/{uid}.repflowClientId`) | Firestore, written only by the API |
| Business identity and branding for a new studio | `seed/business.json` and `brand.config.json` (`npm run business:create`) |

Firestore rules deny all client access; every read and write goes through the API with the Admin SDK.

## Request flows

### Lead capture

1. A form on the marketing site posts to `POST /v1/leads`.
2. The API validates the body and forwards it to RepFlow's lead webhook with the studio's `rfl_` key.
3. RepFlow matches an existing client by email or phone, or creates a lead and starts its follow-up campaigns. The API returns the client id and whether it was new.

### Sign-in and account link

1. The app signs in with Firebase Auth and sends the ID token as `Authorization: Bearer`.
2. The API verifies the token and reads the `role` claim.
3. On `GET /v1/me`, the API reads `users/{uid}`. With no link yet, it finds the RepFlow client with the account's email, or creates one through the lead webhook with source `App sign-up`, and stores the link.

### Booking

1. The app lists sessions with `GET /v1/schedule`, which RepFlow serves for the requested dates.
2. `POST /v1/bookings` resolves the caller's RepFlow client and asks RepFlow to book it. RepFlow enforces capacity and duplicate bookings (409).
3. `DELETE /v1/bookings/:id` checks the booking is among the caller's own before asking RepFlow to cancel it.

### Checkout

1. `POST /v1/checkout` resolves the caller's RepFlow client and asks RepFlow for a checkout for the offering, with the app's return URL.
2. RepFlow creates a hosted checkout on the studio's connected processor and returns its URL, which the app opens. A studio with no processor connected gets `409 conflict`.
3. The client pays on the processor's page. The processor notifies RepFlow, which records the sale and grants the package, then the processor redirects to the return URL.
4. The next `GET /v1/me` shows the package.

Locally the mock stands in for both RepFlow and the processor: its checkout URL is a test page whose Pay button grants the package.
