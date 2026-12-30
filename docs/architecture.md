# Architecture

## Components

| Component | Path | Role |
|---|---|---|
| Marketing site | `apps/site` | Public pages, the blog and lead forms. Calls the public API routes. |
| Web app | `apps/web` | Client accounts (schedule, bookings, purchases) and the staff area: clients, roster, packages, team and the blog editor. |
| iOS and Android apps | `apps/ios`, `apps/android` | Client accounts on mobile. |
| API | `apps/api` | Hono on Vercel. The only backend the clients talk to (`docs/api.md`). |
| RepFlow | separate FastAPI service | The studio's CRM and booking engine, reached through its public booking API v1 with a server key (`docs/repflow.md`). Locally replaced by `tools/repflow-mock`. |
| Firebase | Auth and Firestore | Sign-in (Google, Apple, email and password), the API's account links, and the blog's posts. |
| Payment processor | Stripe, connected per studio in RepFlow | Hosted checkout pages and card handling. |

## Data ownership

| Data | Owner |
|---|---|
| Clients, leads, offerings, packages, schedule, bookings, SMS | RepFlow |
| The team, its roles and their permissions | RepFlow |
| The links from Firebase accounts to clients and staff | RepFlow. `users/{uid}` in Firestore keeps the last answer, written only by the API |
| Sales records and package grants | RepFlow, from the processor's paid events |
| Card details and processor keys | The payment processor and RepFlow. The template never sees either. |
| Sign-in identities and the `role: admin` claim | Firebase Auth |
| Blog posts (`posts/{id}`, with `postSlugs/{slug}` keeping slugs unique) | Firestore, written only by the API |
| RepFlow client access tokens | Memory of each API instance, per client, until they expire |
| Business identity and branding for a new studio | `seed/business.json` and `brand.config.json` (`npm run business:create`) |

Firestore rules deny all client access; every read and write goes through the API with the Admin SDK.

## Request flows

### Lead capture

1. A form on the marketing site posts to `POST /v1/leads`.
2. The API validates the body and forwards it to RepFlow's lead webhook with the studio's `rfl_` key (`REPFLOW_LEAD_KEY`).
3. RepFlow matches an existing client by email or phone, or creates a lead and starts its follow-up campaigns. The API answers `202` either way.

### Sign-in and account link

1. The app signs in with Firebase Auth and sends the ID token as `Authorization: Bearer`.
2. The API verifies the token.
3. On `GET /v1/me`, the API asks RepFlow who the account is linked to. RepFlow matches a new account by its verified email to a staff member or client, and creates a lead for a client nobody has met.
4. When RepFlow cannot tell who the person is, staff send a personal link from the client's page, or choose the client under Accounts. Staff are linked the same way from the Team page.
5. Staff access is the permissions of the person's RepFlow role, mapped to areas in `apps/api/src/staff-access.ts`. The API asks again after a minute.
6. For booking and checkout, the API acts as the client with a RepFlow access token from a server session, cached in memory until shortly before it expires.

### Booking

1. The app lists sessions with `GET /v1/schedule`: RepFlow's class sessions for the dates merged with the open slots of each appointment offering. Each session id encodes which of the two it is.
2. `POST /v1/bookings` decodes the id and books the class seat or the appointment slot as the caller's RepFlow client. RepFlow refuses full sessions, duplicate bookings, taken slots, closed booking windows and sessions the client holds no package for (409).
3. `DELETE /v1/bookings/:id` cancels as the client; RepFlow refuses anyone else's booking (404).

### Checkout

1. `POST /v1/checkout` asks RepFlow, as the caller's client, for a checkout for the offering (a RepFlow package), with a success and a cancel URL: the app's return URL with `checkout=success` or `checkout=cancelled`.
2. RepFlow creates a hosted checkout on the studio's connected processor and returns its URL, which the app opens. A studio with no processor connected gets `409 conflict`.
3. The client pays on the processor's page. The processor notifies RepFlow, which records the sale and grants the package, then the processor redirects to the success URL. Cancelling redirects to the cancel URL.
4. The app asks for `GET /v1/me` until the package, which has the checkout's id, is there.

Locally the mock stands in for both RepFlow and the processor: its checkout URL is a test page whose Pay button grants the package.

### Packages

1. Staff with the `packages` area create or edit a package in the web app, and the API writes it to RepFlow as that staff member.
2. RepFlow checks their permission, stores the package and adds it to the studio's payment processor.
3. `GET /v1/offerings` lists the packages that are for sale, so web, iOS and Android show it without a release.

### Connecting to RepFlow

1. `npm run repflow:connect` sends RepFlow a connection request with the scopes the API needs, and prints a code.
2. A RepFlow admin finds the request by its code and approves it for a location.
3. The script collects the app's server key and lead key, which RepFlow hands out once, and writes them to `apps/api/.env`.

### Blog

1. An admin writes a post in the web app's rich-text editor (BlockNote), which reads and writes HTML. The API sanitizes the HTML on each save and stores only that. A new post is a draft.
2. Creating a post or changing its slug runs in a transaction that claims `postSlugs/{slug}`, so two posts cannot share an address.
3. Publishing makes the post visible on `GET /v1/blog` and `GET /v1/blog/:slug`. Drafts never appear there. A save, publish or unpublish names the version it is based on, and the API refuses it if the post has changed since.
4. The site reuses the API's answers for 30 seconds, so publishing, editing and unpublishing show up within a minute or two without a deploy. If the API cannot answer, a running site keeps serving its last pages, and a build goes ahead with an empty blog.

While RepFlow cannot answer, `GET /v1/me` gives an admin `client: null`, so the admin area and the blog editor still open.
