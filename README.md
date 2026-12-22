# Avenir Platform

Avenir Platform is Avenir's custom software for service businesses and the starting point for each client project: a marketing site, a web app for clients and admins, iOS and Android apps, and one API in front of RepFlow. Avenir runs its own marketing site (avenirsolutions.tech/platform) and CRM on it. RepFlow is the source of truth for clients, bookings, offerings and packages, payments and client SMS. Each studio connects its own payment processor in RepFlow.

```
apps/api/             TypeScript API (Hono) for Vercel; Firebase Auth and Firestore; talks to RepFlow
apps/web/             Next.js web app: client schedule, bookings and purchases, and the admin area with the blog editor
apps/site/            Next.js marketing site (Avenir's own landing page and blog); its enquiry form creates leads in RepFlow
apps/ios/             SwiftUI app (XcodeGen)
apps/android/         Kotlin and Jetpack Compose app
tools/repflow-mock/   Local stand-in for RepFlow and the payment processor
seed/                 Demo business the mock loads, and blog posts (`seed/blog`)
brand.config.json     Brand name, tagline and colors
docs/api.md           The API contract every client builds against
docs/repflow.md       The RepFlow endpoints the API calls
docs/architecture.md  Components, data ownership and request flows
```

To leave an app out of a client's project, delete its folder, and for `web` or `site` its entry in the root `package.json` workspaces and `dev` script.

## Ports

| Service | Port |
|---|---|
| API | 8810 |
| RepFlow mock | 8811 |
| Web app | 3410 |
| Marketing site | 3411 |
| Auth emulator | 9619 |
| Firestore emulator | 8406 (websocket 9670) |
| Emulator UI | 4326 |

## Run locally

Requirements: Node 22 (`.nvmrc`), Java 21 for the Firestore emulator, Xcode 26 and XcodeGen for iOS, Android Studio (or the Android SDK) for Android. No keys are needed.

```bash
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp apps/site/.env.example apps/site/.env.local

npm run emulators   # terminal 1: Firebase Auth and Firestore, project demo-template-studio
npm run dev         # terminal 2: RepFlow mock, API, web app and site
npm run seed        # once the API is up: demo accounts and blog posts in the emulators
```

Sign in as `client@template.test` or `admin@template.test`, password `template-123`. The web app is at http://localhost:3410, the site at http://localhost:3411 and the emulator UI at http://127.0.0.1:4326. Checkout opens the mock's test payment page; texts sent from the admin area are listed at http://localhost:8810/v1/dev/sms.

Mobile apps run against the same local stack:

- **iOS:** `cd apps/ios && xcodegen generate`, open `TemplateStudio.xcodeproj`, run the `TemplateStudio-Local` scheme on a simulator.
- **Android:** open `apps/android` in Android Studio and run the `debug` build on an emulator, or `./gradlew installDebug`. The emulator reaches the host at `10.0.2.2`.

Email and password sign-in works against the emulator. Google and Apple sign-in need the production Firebase project (see each app's README).

| Script | What it does |
|---|---|
| `npm run kickoff -- --name "Acme Fitness" [--bundle-id com.acme.app]` | Renames the template's identity across every app |
| `npm run business:create` | Sets the business identity, and with `--repflow-dir` creates the location and its lead key in RepFlow |
| `npm run connect -- --scope <team> [--api-url <url>]` | Sets a shared lead secret on the Vercel site and API projects, and the site's `API_URL` |
| `npm run dev` | Mock, API, web app and site in watch mode (`dev:api`, `dev:web`, `dev:site`, `dev:repflow` run one) |
| `npm run emulators` | Firebase Auth and Firestore emulators |
| `npm run seed` | Demo accounts and blog posts in the emulators |
| `npm run blog:load -- [--project <id>] [--dry-run]` | Creates the posts in `seed/blog` as drafts, in the emulator or a real Firebase project |
| `npm run admin:grant -- --email <email> [--revoke]` | Gives an account the admin role |
| `npm run typecheck` / `npm test` | Every workspace |

## Start a client project

1. Create the repo from this template (`gh repo create <name> --template EVaughan00/avenir-platform --private --clone`).
2. `npm install`, then `npm run kickoff -- --name "Acme Fitness" --bundle-id com.acmefitness.app`. This replaces the display name, slug, Xcode target and bundle id, Android application id and package, and the Firebase demo project id.
3. Set the brand colors and tagline in `brand.config.json`, the iOS theme (`apps/ios/*/Core/Theme.swift`) and the Android theme, the site copy in `apps/site`, and the icons (`favicon.ico`, `icon.png`, `apple-icon.png` in `apps/site/src/app` and `apps/web/app`).
4. Get RepFlow access (see below), then point the API at the location. RepFlow operators can create it in one step:

   ```bash
   npm run business:create -- --name "Acme Fitness" --timezone America/Denver \
     --repflow-dir ~/Projects/repflow-live-fastapi --env dev --repflow-url https://<repflow-api-host>
   ```

   This runs RepFlow's `create_location.py` (interactive; skip it with `--location-id` and `--location-slug` for an existing location), mints the location's `rfl_` lead key and writes `REPFLOW_URL`, `REPFLOW_LOCATION` and `REPFLOW_LEAD_KEY` into `apps/api/.env`. It then prints the call the location owner makes to mint the server app key (`REPFLOW_APP_KEY`). Without `--repflow-dir` it only updates the local demo business.
5. Create the Vercel projects (`<slug>` for the site, `<slug>-api` for the API, `<slug>-web` for the web app; see each app's README), then connect the site to the API:

   ```bash
   npm run connect -- --scope <vercel-team> --api-url https://api.acmefitness.com
   ```

   This sets one new `LEAD_INTAKE_SECRET` on both projects (the API accepts leads only from the site's server) and the site's `API_URL`. Pass `--api-project` and `--site-project` for other project names. Redeploy both to apply. Run it again any time to rotate the secret.
6. The studio owner connects their Stripe account in RepFlow under Settings → Payments.
7. Create the Firebase project, enable Google, Apple and email/password sign-in, and follow the deploy notes in each app's README.

## RepFlow access

RepFlow is private. Everything in this repo runs locally against the bundled mock (`tools/repflow-mock`) with no RepFlow access.

To connect a deployment to the real RepFlow:

1. Request access at https://repflow-ai.com/request-access (or email evaughan@avenirsolutions.tech) with your email and the business name.
2. You'll get a RepFlow login (sign in at https://repflow-ai.com/login) and the business's location keys: `REPFLOW_URL`, `REPFLOW_LOCATION`, `REPFLOW_LEAD_KEY` and `REPFLOW_APP_KEY`.
3. Set the keys on the API.

Keys belong to one location and can be revoked at any time. `business:create --repflow-dir` needs the private RepFlow repo and its production credentials, so only RepFlow operators can run it.

## Deploy

| App | Deploys to |
|---|---|
| `api` | Vercel project, root `apps/api` |
| `web` | Vercel project, root `apps/web` |
| `site` | Vercel project, root `apps/site` |
| `ios` | Xcode Cloud to TestFlight |
| `android` | Google Play |

Environment variables for each app are in its README.
