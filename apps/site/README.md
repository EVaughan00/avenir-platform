# Marketing site

Avenir's own landing page: one long home page (hero, the problem with juggling many tools, client logos, what you get, RepFlow's AI, a live walkthrough of the platform, how it works, FAQ, enquiry form) and a privacy page. Next.js (app router) and Tailwind, server-rendered and fully static.

- **Brand.** Name, tagline and colors come from `brand.config.json` at the repo root. `src/lib/brand.ts` puts the colors on `<html>` as CSS variables and `src/app/globals.css` maps them to Tailwind colors. The Avenir mark is `public/brand/avenir-mark.png`.
- **Copy.** Every word on the site is in `src/content.ts`, including the client logo list.
- **Client logos** live in `public/clients/` and scroll in a CSS marquee (`src/components/LogoMarquee.tsx`). It pauses on hover or with its pause button, and shows a static row under reduced motion.
- **Enquiry form** posts through a server action (`src/app/actions.ts`) to `POST /v1/leads` with source `Avenir website`. The name is split into first and last name; business name, what they need and the message go in `fields`. RepFlow owns follow-up.
- **Search and AI.** The layout carries JSON-LD (Organization, Service, FAQPage) from `src/lib/seo.ts`. `/sitemap.xml`, `/robots.txt`, `/llms.txt` and the Open Graph image are generated from the same copy.
- **Sign in** links to the web app at `NEXT_PUBLIC_APP_URL`.

## Environment

Copy `.env.example` to `.env.local`.

| Variable | Purpose |
|---|---|
| `API_URL` | API origin, server only. Defaults to `http://localhost:8810` in development. |
| `LEAD_INTAKE_SECRET` | Server only. The same value as the API's; leads without it are refused. Defaults to the local value in development. |
| `NEXT_PUBLIC_APP_URL` | Web app origin. Defaults to `http://localhost:3410` in development. |
| `NEXT_PUBLIC_SITE_URL` | This site's public origin, for canonical URLs, the sitemap and structured data. Defaults to `https://avenirsolutions.tech` in production. Include the base path when one is set. |
| `NEXT_PUBLIC_BASE_PATH` | Optional path prefix when the site is served under another site, e.g. `/platform`. Empty at a domain root. |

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
2. Set `API_URL` to the deployed API, `LEAD_INTAKE_SECRET` to the API's value, `NEXT_PUBLIC_APP_URL` to the deployed web app and `NEXT_PUBLIC_SITE_URL` to the site's address; under a subpath, also set `NEXT_PUBLIC_BASE_PATH`.
3. Point the site's domain at the project.
