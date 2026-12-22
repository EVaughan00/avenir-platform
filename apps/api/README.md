# API

The one backend for the web app, marketing site and mobile apps. Hono on Vercel, TypeScript. The contract is `docs/api.md`; how it reaches RepFlow is `docs/repflow.md`.

## Run locally

```bash
cp apps/api/.env.example apps/api/.env     # works as is
npm run emulators                          # Firebase Auth 9619, Firestore 8406, UI 4326
npm run dev:repflow                        # RepFlow mock on 8811
npm run dev:api                            # http://localhost:8810
npm run seed                               # demo accounts (needs the emulators and the mock)
```

The seed creates `admin@template.test` (admin) and `client@template.test` (linked to the mock's member Jordan Rivera), both with password `template-123`. Rerunning it is safe.

`npm run admin:grant -- --email someone@example.com [--revoke]` sets or removes the `role: "admin"` custom claim. The person's apps see it after their ID token refreshes.

```bash
npm run typecheck -w @template/api
npm test -w @template/api                  # runs against the RepFlow mock in-process, no network
```

## Environment

| Variable | Default with `APP_ENV=local` | Meaning |
|---|---|---|
| `APP_ENV` | | `local` or `prod` (the default when unset). `local` fills in the defaults in this table and mounts `/v1/dev/*`. |
| `PORT` | `8810` | Local server port. |
| `FIREBASE_PROJECT_ID` | `demo-template-studio` | Firebase project whose ID tokens are accepted. |
| `FIREBASE_SERVICE_ACCOUNT` | | Service-account JSON, raw or base64. Needed on Vercel. |
| `FIREBASE_AUTH_EMULATOR_HOST` | `127.0.0.1:9619` | Auth emulator. Unset in production. |
| `FIRESTORE_EMULATOR_HOST` | `127.0.0.1:8406` | Firestore emulator. Unset in production. |
| `REPFLOW_URL` | `http://localhost:8811` | RepFlow API base. |
| `REPFLOW_KEY` | `rfl_local_dev` | The studio's RepFlow integration key. `npm run business:create` writes it for a real studio. |
| `PUBLIC_API_URL` | `http://localhost:8810` | This API's public base URL. Checkout from a mobile app returns through `/v1/checkout/return` here. |
| `WEB_BASE_URL` | `http://localhost:3410` | Where checkout returns when the app passes no `returnUrl`. |
| `CORS_ORIGINS` | `http://localhost:3410,http://localhost:3411` | Comma-separated browser origins (web app, site). An http(s) checkout `returnUrl` must be on one of these or on `WEB_BASE_URL`. |
| `APP_URL_SCHEMES` | `com.example.templatestudio` (all environments) | Comma-separated custom URL schemes of the mobile apps. A checkout `returnUrl` with any other non-http(s) scheme is refused. |

The API holds no payment keys. Each studio connects its payment processor in RepFlow, and `POST /v1/checkout` asks RepFlow for the hosted checkout page.

## Layout

| Path | Contents |
|---|---|
| `src/create-app.ts` | Routing, CORS and error handling. `src/index.ts` is the Vercel entry, `src/local-server.ts` the local one. |
| `src/config/env.ts` | Environment, validated with zod. |
| `src/middleware/auth.ts` | Firebase ID token verification and the admin guard. |
| `src/accounts.ts` | Links a Firebase account to its RepFlow client (`users/{uid}.repflowClientId`). |
| `src/repflow/` | The RepFlow client: snake_case wire shapes in, API types out, RepFlow errors mapped to API errors. |
| `src/routes/` | Public, signed-in, admin and dev routes. |

## Deploy

Create a Vercel project with root directory `apps/api` (framework preset: Hono). Set `APP_ENV=prod`, `PUBLIC_API_URL`, `APP_URL_SCHEMES`, `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT`, `REPFLOW_URL`, `REPFLOW_KEY`, `WEB_BASE_URL` and `CORS_ORIGINS` for the production web and site origins. Then `vercel deploy --prod` from `apps/api`, or push to the connected branch.
