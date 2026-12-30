# Web app

The signed-in web app for clients and studio staff. Next.js (app router) and Tailwind, talking only to the API (`docs/api.md`). Sign-in is Firebase Auth: Google, Apple, and email and password.

- **Clients** see upcoming bookings, their membership and packages (Home), book and cancel sessions (Schedule), and buy or join offerings, at once or in installments, through the API's hosted checkout (Offerings). They can cancel or keep a membership, change its card, and delete their account (Account).
- **Staff** see the areas their RepFlow role opens, and admins (Firebase custom claim `role: admin`) see all of them. **Clients** has search, and a client's packages, bookings, texts and connected account. **Accounts** lists accounts waiting for staff to choose their client. **Roster** is the week's sessions. **Packages** creates, edits and archives packages in RepFlow. **Team** shows each person's role, what it opens and the account they sign in with. **Blog** lists the site's posts and edits them in a rich-text editor: save a draft, publish, unpublish and delete. Saving a published post updates the live page.

`/link` is where personal links open. It connects the account that signs in there to the client or staff member the link was made for.

The brand name and colors come from `brand.config.json` at the repo root. `lib/brand.ts` turns the colors into CSS variables on `<html>`, and `app/globals.css` maps them to Tailwind colors (`bg-primary`, `text-accent` and so on). Dates and times show in the studio's timezone from `GET /v1/business`.

## Environment

Copy `.env.example` to `.env.local`. The example values work unchanged against the local API and the Firebase emulators.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | API origin. Defaults to `http://localhost:8810` in development. |
| `NEXT_PUBLIC_SITE_URL` | The marketing site's public address, base path included (e.g. `https://example.com/platform`), for links to live blog posts and the images in the blog editor. Defaults to `http://localhost:3411` in development; without it there is no live link. |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web API key. Any value works against the emulator. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase auth domain, used by the Google and Apple popups. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project id (`demo-template-studio` locally). |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase web app id. Optional locally. |
| `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR` | Auth emulator URL, `http://127.0.0.1:9619` locally. Leave empty in production. |
| `NEXT_PUBLIC_APPLE_SIGN_IN` | `true` shows "Continue with Apple". Set it once the Apple provider has its Services ID, Team ID and key in Firebase. Always shown against the emulator. |

## Run

From the repo root, start the emulators, seed, and run everything:

```sh
npm run emulators   # Auth on 9619, Firestore
npm run seed
npm run dev         # RepFlow mock, API on 8810, web on 3410, site on 3411
```

Or only this app: `npm run dev -w @template/web`, then open http://localhost:3410.

Seeded logins (password `template-123`):

- `admin@template.test`: every staff area
- `maya@template.test` (Manager) and `sam@template.test` (Assistant Coach): the areas of their role
- `client@template.test`: client area

The Auth emulator fakes Google and Apple: the popup lets you pick or create a test account.

Email sign-up sends a verification email. An unverified account sees a "Verify your email" screen until it is verified, or until it opens a personal link. The emulator sends no email: it prints the verification link in its log and in the Emulator UI (Authentication tab).

## Checks

```sh
npm run typecheck -w @template/web
npm run lint -w @template/web
npm test -w @template/web        # the editor round-trip of post HTML, the package form
npm run build -w @template/web
```

## Deploy (Vercel)

1. Create a Vercel project from this repo with **Root Directory** `apps/web`. Vercel detects Next.js and installs the npm workspace from the repo root.
2. Set the `NEXT_PUBLIC_*` variables above for the real Firebase project, the deployed API URL and the site's address. Leave `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR` unset.
3. In Firebase Auth, enable Google and Email/Password (and Apple, with `NEXT_PUBLIC_APPLE_SIGN_IN=true`), and add the Vercel domain to **Authorized domains**.
4. Make sure the API allows the web app's origin (CORS) and accepts its URL as a checkout `returnUrl`.
