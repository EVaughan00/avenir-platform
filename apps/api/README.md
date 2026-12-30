# API

The one backend for the web app, marketing site and mobile apps. Hono on Vercel, TypeScript. The contract is `docs/api.md`; how it reaches RepFlow is `docs/repflow.md`.

## Run locally

```bash
cp apps/api/.env.example apps/api/.env     # works as is
npm run emulators                          # Firebase Auth 9619, Firestore 8406, UI 4326
npm run dev:repflow                        # RepFlow mock on 8811
npm run dev:api                            # http://localhost:8810
npm run seed                               # demo accounts and blog posts (needs the emulators and the mock)
```

The seed creates these accounts with password `template-123` and links them as a first sign-in does: `admin@template.test` (admin, Owner), `maya@template.test` (Manager), `sam@template.test` (the custom role Assistant Coach) and `client@template.test` (the mock's client Jordan Rivera, who holds a class pack and a coaching session). Rerunning it is safe. It also creates the posts in `seed/blog` that the blog does not have yet and publishes the first two. The mock resets its data when it restarts; rerun the seed afterwards.

`npm run admin:grant -- --email someone@example.com [--revoke]` sets or removes the `role: "admin"` custom claim, which opens every part of the staff area and keeps the blog open when RepFlow is down. Other staff need no claim: their RepFlow role decides. The person's apps see it after their ID token refreshes.

`npm run blog:load -- [--project <firebase project id>] [--dry-run]` converts the Markdown posts in `seed/blog` to HTML, creates them as drafts and skips slugs the blog already has. It never publishes. Without `--project` it writes to the Firestore emulator. With one, it signs in with `FIREBASE_SERVICE_ACCOUNT`, or with Google application default credentials (`gcloud auth application-default login`) when that is unset.

```bash
npm run typecheck -w @template/api
npm test -w @template/api                  # runs against the RepFlow mock in-process, no network
```

## Environment

| Variable | Default with `APP_ENV=local` | Meaning |
|---|---|---|
| `APP_ENV` | | `local` or `prod` (the default when unset). `local` fills in the defaults in this table and mounts `/v1/dev/*`; it is refused on Vercel. |
| `PORT` | `8810` | Local server port. |
| `HOST` | `127.0.0.1` | Local server address. `0.0.0.0` opens it to devices on the network, where anyone can sign in as any emulator account. |
| `FIREBASE_PROJECT_ID` | `demo-template-studio` | Firebase project whose ID tokens are accepted. |
| `FIREBASE_SERVICE_ACCOUNT` | | The Admin SDK service-account key: its JSON, or the base64 of it. Required in prod, and its `project_id` must equal `FIREBASE_PROJECT_ID`. |
| `FIREBASE_AUTH_EMULATOR_HOST` | `127.0.0.1:9619` | Auth emulator. The API refuses to start with it set outside `APP_ENV=local`. |
| `FIRESTORE_EMULATOR_HOST` | `127.0.0.1:8406` | Firestore emulator. Refused outside `APP_ENV=local`, as above. |
| `REPFLOW_URL` | `http://localhost:8811` | RepFlow API origin. |
| `REPFLOW_LOCATION` | `template-studio` | The studio's RepFlow location, by slug or id. |
| `REPFLOW_APP_KEY` | `rfk_local_dev` | A RepFlow booking API server key (`rfk_`). Optional, see below. |
| `REPFLOW_LEAD_KEY` | `rfl_local_dev` | A RepFlow lead webhook key (`rfl_`). |
| `LEAD_INTAKE_SECRET` | `local-dev-lead-intake-secret` | Shared with the marketing site; `POST /v1/leads` requires it as `X-Lead-Secret`. At least 24 characters. |
| `PUBLIC_API_URL` | `http://localhost:8810` | This API's public base URL. Checkout from a mobile app returns through `/v1/checkout/return` here. |
| `WEB_BASE_URL` | `http://localhost:3410` | Where checkout returns when the app passes no `returnUrl`, and where personal links open (`/link`). |
| `CORS_ORIGINS` | `http://localhost:3410,http://localhost:3411` | Comma-separated browser origins (web app, site). An http(s) checkout `returnUrl` must be on one of these or on `WEB_BASE_URL`. |
| `APP_URL_SCHEMES` | `com.example.templatestudio` (all environments) | Comma-separated custom URL schemes of the mobile apps. A checkout `returnUrl` with any other non-http(s) scheme is refused. |

The four `REPFLOW_` defaults point at the mock and apply only when `REPFLOW_URL` is unset, so a local API pointed at a real RepFlow never sends it the mock's keys. In prod, `REPFLOW_URL`, `PUBLIC_API_URL` and `WEB_BASE_URL` must be https. The API checks all of this when it starts and refuses to boot on a problem, naming the variable.

`npm run repflow:connect` gets the four `REPFLOW_` values for a real studio.

The API holds no payment keys. Each studio connects its payment processor in RepFlow, and `POST /v1/checkout` asks RepFlow for the hosted checkout page.

### Running without a server key

The API can be deployed before it is connected, without `REPFLOW_APP_KEY`. It boots and serves `GET /v1/health`, `POST /v1/leads`, `GET /v1/checkout/return` and the blog; every route that needs RepFlow's booking API, `GET /v1/me` for clients included, answers `503` with code `unavailable` and a message naming `REPFLOW_APP_KEY`. A `REPFLOW_APP_KEY` that is set must still start with `rfk_`.

## Layout

| Path | Contents |
|---|---|
| `src/create-app.ts` | Routing, CORS and error handling. `src/index.ts` is the Vercel entry, `src/local-server.ts` the local one. |
| `src/config/env.ts` | Environment, validated with zod. |
| `src/middleware/auth.ts` | Firebase ID token verification and the guard for each staff area. |
| `src/staff-access.ts` | Which RepFlow permissions open each area. |
| `src/accounts.ts`, `account-store.ts` | Links Firebase accounts to RepFlow clients and staff, personal links, closing an account; and `users/{uid}`. |
| `src/posts.ts` | The blog's posts in Firestore: slugs, drafts and publishing. `src/lib/html.ts` sanitizes their HTML. |
| `src/repflow/client.ts` | The RepFlow client: booking API calls, server sessions and the access token cache (`tokens.ts`). |
| `src/repflow/map.ts`, `session-id.ts`, `errors.ts` | RepFlow shapes to API types, the opaque session ids, RepFlow error codes to API errors. |
| `src/routes/` | Public, signed-in, staff and dev routes. |

## Deploy

Create a Vercel project with root directory `apps/api` (framework preset: Hono). `src/index.ts` is the function; `vercel.json` pins it to `iad1` with a 30-second limit. Leave `APP_ENV` unset and set these for Production:

| Variable | Value |
|---|---|
| `FIREBASE_PROJECT_ID` | The production Firebase project id |
| `FIREBASE_SERVICE_ACCOUNT` | That project's Admin SDK key JSON, or its base64 (`base64 -i key.json`) |
| `REPFLOW_URL` | RepFlow's https origin |
| `REPFLOW_LOCATION` | The studio's location slug or id |
| `REPFLOW_LEAD_KEY` | The location's `rfl_` lead webhook key |
| `LEAD_INTAKE_SECRET` | Random, at least 24 characters; the same value as the site's |
| `REPFLOW_APP_KEY` | The `rfk_` server key. Its app needs the scopes in `docs/repflow.md` |
| `PUBLIC_API_URL` | This API's https URL |
| `WEB_BASE_URL` | The web app's https URL |
| `CORS_ORIGINS` | The web app's and marketing site's origins, comma-separated |
| `APP_URL_SCHEMES` | Only if the mobile apps' scheme differs from the default |

Do not set `FIREBASE_AUTH_EMULATOR_HOST`, `FIRESTORE_EMULATOR_HOST` or `APP_ENV=local`: the API refuses to start with them. Then `vercel deploy --prod` from `apps/api`, or push to the connected branch, and check `GET /v1/health`.
