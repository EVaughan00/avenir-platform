# Marketing site

Avenir's own landing page: one long home page (hero, the problem with juggling many tools, client logos, what you get, RepFlow's AI, a live walkthrough of the platform, how it works, FAQ, enquiry form), a blog and a privacy page. Next.js (app router) and Tailwind, prerendered and refreshed as posts change.

- **Brand.** Name, tagline and colors come from `brand.config.json` at the repo root. `src/lib/brand.ts` puts the colors on `<html>` as CSS variables and `src/app/globals.css` maps them to Tailwind colors. The Avenir mark is `public/brand/avenir-mark.png`.
- **Copy.** Every word on the site is in `src/content.ts`, including the client logo list.
- **Blog.** `/blog` and `/blog/<slug>` show the posts published in the web app's admin area, read from the API (`src/lib/blog.ts`). Changes appear within a minute or two without a deploy. If the API can't answer, a build shows an empty blog and a running site keeps its last pages. In a post, write links and images on this site as root-relative paths (`/#contact`, `/blog/<slug>`, `/case-studies/photo.jpg`); the base path is added.
- **Client logos** live in `public/clients/` and scroll in a CSS marquee (`src/components/LogoMarquee.tsx`). It pauses on hover or with its pause button, and shows a static row under reduced motion. A client with a `caseStudy` slug in `src/content.ts` links to that post while it is published.
- **Enquiry form** posts through a server action (`src/app/actions.ts`) to `POST /v1/leads` with source `Avenir website`. The name is split into first and last name; business name, what they need and the message go in `fields`. RepFlow owns follow-up. See [Bot check](#bot-check).
- **Search and AI.** The layout carries JSON-LD (Organization, Service, FAQPage) from `src/lib/seo.ts`. `/sitemap.xml`, `/robots.txt`, `/llms.txt` and the Open Graph image are generated from the same copy. Published posts are in the sitemap and `llms.txt`, and each post page has its own BlogPosting JSON-LD.
- **Sign in** links to the web app at `NEXT_PUBLIC_APP_URL`.

## Bot check

The enquiry form is protected by [Vercel BotID](https://vercel.com/docs/botid), because a lead in RepFlow can trigger texts and calls.

- **Client.** `src/instrumentation-client.ts` calls `initBotId`, which runs an invisible challenge in the browser and attaches its result as headers to the form's server action request: a `POST` to the home page, which is the base path (`/platform`) or `/` at a domain root.
- **Server.** `submitContact` calls `checkBotId()` first. A bot gets the same success message a person sees, no lead is created, and the function logs `Enquiry dropped: BotID classified the request as a bot`. If the check itself fails, the enquiry is accepted and the error logged.
- **Level.** Basic mode, which is free on every plan. Deep Analysis is a paid Firewall setting on the Vercel project and needs no code change.
- **Vercel only.** The check needs Vercel's request context and OIDC token. In development (`next dev`) it always returns "human", and under `next start` or other hosting it fails, so the form falls back to accepting every enquiry.

### Serving under another domain

The BotID client fetches its challenge from fixed paths at the root of the page's origin, without the base path: `/149e9513-01fa-4fb0-aad4-566afd725d1b/2d206a39-8ed7-437e-a3be-862e0f06eea3/...`. Vercel answers these paths itself on every Vercel deployment, so when the other domain's site is also on Vercel (as avenirsolutions.tech is), nothing more is needed. If that site is hosted elsewhere, add a rewrite there that sends `/149e9513-01fa-4fb0-aad4-566afd725d1b/:path*` to this project's deployment at the same path.

The challenge records the host the visitor loaded the page from, which differs from this project's host once another site proxies it. `checkBotId` passes the host of `NEXT_PUBLIC_SITE_URL`, in both its www and bare forms, as `extraAllowedHosts` so those visitors verify as people. Keep `NEXT_PUBLIC_SITE_URL` set to the address visitors use.

## Environment

Copy `.env.example` to `.env.local`.

| Variable | Purpose |
|---|---|
| `API_URL` | API origin, server only, for the blog and the enquiry form. Defaults to `http://localhost:8810` in development. |
| `LEAD_INTAKE_SECRET` | Server only. The same value as the API's; leads without it are refused. Defaults to the local value in development. |
| `NEXT_PUBLIC_APP_URL` | Web app origin. Defaults to `http://localhost:3410` in development. |
| `NEXT_PUBLIC_SITE_URL` | This site's public origin, for canonical URLs, the sitemap, structured data and BotID's host check. Defaults to `https://avenirsolutions.tech` in production. Include the base path when one is set. |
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
