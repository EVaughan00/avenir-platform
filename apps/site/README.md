# Marketing site

The public landing site: one long home page (hero, about, offerings, how it works, testimonials, FAQ, contact form) and a privacy page. Next.js (app router) and Tailwind, server-rendered.

- **Brand.** Name, tagline and colors come from `brand.config.json` at the repo root. `src/lib/brand.ts` puts the colors on `<html>` as CSS variables and `src/app/globals.css` maps them to Tailwind colors.
- **Copy.** Every word on the site is in `src/content.ts`. The testimonials there are placeholders.
- **Offerings** come from `GET /v1/offerings` and the phone and email from `GET /v1/business`, fetched on the server and cached for five minutes. If the API is down the offerings section shows a link to the app instead, and contact details fall back to `src/content.ts`.
- **Contact form** posts through a server action (`src/app/actions.ts`) to `POST /v1/leads` with source `Website contact form`. The interest and message answers go in `fields`. RepFlow owns follow-up.
- **Calls to action** ("Book a class", "Sign in", offering buttons) link to the web app at `NEXT_PUBLIC_APP_URL`.

## Environment

Copy `.env.example` to `.env.local`.

| Variable | Purpose |
|---|---|
| `API_URL` | API origin, server only. Defaults to `http://localhost:8810`. |
| `NEXT_PUBLIC_APP_URL` | Web app origin. Defaults to `http://localhost:3410`. |

## Run

```sh
npm run dev -w @template/site   # http://localhost:3411
```

`npm run dev` at the repo root starts it alongside the API and web app.

## Checks

```sh
npm run typecheck -w @template/site
npm run lint -w @template/site
npm run build -w @template/site
```

## Deploy (Vercel)

1. Create a Vercel project from this repo with **Root Directory** `apps/site`.
2. Set `API_URL` to the deployed API and `NEXT_PUBLIC_APP_URL` to the deployed web app.
3. Point the studio's domain at the project.
