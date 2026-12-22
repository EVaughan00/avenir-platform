# API contract (v1)

The web app, the marketing site and both mobile apps talk only to this API. The API talks to RepFlow (clients, bookings, offerings, payments, SMS) and to Firestore (account links and blog posts).

- Base URL locally: `http://localhost:8810` (Android emulator: `http://10.0.2.2:8810`).
- JSON in and out, camelCase fields, ISO 8601 timestamps with offset.
- Signed-in routes take `Authorization: Bearer <Firebase ID token>`.
- Errors: `{ "error": { "code": "not_found", "message": "Human readable" } }` with a matching HTTP status. Codes: `bad_request`, `unauthenticated`, `forbidden`, `not_found`, `conflict`, `upstream_error`, `unavailable` (the deployment's RepFlow connection is not set up: no app key, in which case only health, leads and the blog work, or RepFlow refused the key or location), `internal` (an unexpected failure, status 500).
- Roles come from the Firebase custom claim `role`: `admin` or absent (client).

## Types

```ts
type Money = { amount: number; currency: string }        // amount in minor units (cents)

type Business = { name: string; timezone: string; phone: string | null; email: string | null }

type Offering = {
  id: string
  name: string
  kind: "intro" | "class_pack" | "membership" | "appointment"
  description: string | null
  price: Money
  sessions: number | null        // sessions included; null = unlimited or not applicable
  durationDays: number | null    // validity; null = no expiry
}

type Session = {                 // a bookable class or appointment slot
  id: string
  kind: "class" | "appointment"
  name: string
  startsAt: string
  endsAt: string
  staffName: string | null
  location: string | null
  capacity: number
  spotsLeft: number
}

type ClientPackage = { offeringId: string; name: string; remainingSessions: number | null; expiresAt: string | null }

type Client = {
  id: string                     // RepFlow client id
  firstName: string
  lastName: string | null
  email: string | null
  phone: string | null
  status: "lead" | "trial" | "member" | "inactive"
  packages: ClientPackage[]
}

type Booking = {
  id: string
  sessionId: string
  kind: "class" | "appointment"
  name: string
  startsAt: string
  endsAt: string
  status: "booked" | "cancelled"
}

type BlogPostSummary = {
  id: string
  slug: string                   // lowercase letters, numbers and single hyphens; unique
  title: string
  excerpt: string
  coverImageUrl: string | null   // a full http(s) URL
  authorName: string
  tags: string[]
  publishedAt: string | null     // set on the first publish; null only in admin routes
  updatedAt: string
}

type BlogPost = BlogPostSummary & {
  contentHtml: string            // sanitized
  metaTitle: string              // the title when not set
  metaDescription: string        // the excerpt when not set
}

type AdminBlogPostSummary = BlogPostSummary & { status: "draft" | "published"; createdAt: string }

type AdminBlogPost = AdminBlogPostSummary & {
  contentHtml: string            // sanitized
  metaTitle: string | null
  metaDescription: string | null
}

type Me = { uid: string; email: string | null; displayName: string | null; role: "admin" | "client"; client: Client | null }
```

## Public routes

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/v1/health` | | `{ ok: true }` |
| GET | `/v1/business` | | `Business` |
| GET | `/v1/offerings` | | `{ offerings: Offering[] }` |
| GET | `/v1/schedule` | `from`, `to` (YYYY-MM-DD, both inclusive, at most 31 days apart; default today to 7 days ahead) | `{ sessions: Session[] }` |
| GET | `/v1/blog` | `limit` (1 to 50, default 20), `cursor` (the last page's `nextCursor`) | `{ posts: BlogPostSummary[], nextCursor: string \| null }`, newest first |
| GET | `/v1/blog/:slug` | | `BlogPost` (`404 not_found` for a draft) |
| POST | `/v1/leads` | `{ firstName, lastName?, email?, phone?, source, fields?: {label, value}[] }`; needs email or phone | `202 { received: true }` |

`/v1/leads` is what the landing page's forms call, from the site's server. It requires the header `X-Lead-Secret: <LEAD_INTAKE_SECRET>` and answers 401 without it, so only the site can create leads. The API forwards it to RepFlow's lead webhook, so RepFlow owns follow-up (SMS, email, campaigns). The response is the same whether or not the person is already a client, so the public form does not reveal who is.

## Signed-in routes

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/v1/me` | | `Me` |
| GET | `/v1/me/bookings` | | `{ bookings: Booking[] }` upcoming first |
| POST | `/v1/bookings` | `{ sessionId }` | `201 Booking` (`409 conflict` when full, already booked or already started) |
| DELETE | `/v1/bookings/:id` | | `204` (only the caller's own booking) |
| POST | `/v1/checkout` | `{ offeringId, returnUrl? }` | `{ url }` to open in a browser |

`GET /v1/me` links the Firebase account to a RepFlow client the first time it is called, and again if the linked client is gone from RepFlow: it opens a RepFlow server session for the account's email, which finds that client or creates a lead (lead source `RepFlow: Branded App`) named from the Firebase display name. It does this only when the account's email is verified (`email_verified` in the ID token; always true for Google and Apple). The link is stored at `users/{uid}`.

`client` is `null` when the account has no email, when its email is not verified, when several RepFlow clients share the email, or for an admin with no client record. The other signed-in routes then return `400 bad_request` with a message saying which. An admin also gets `null` while RepFlow cannot answer, so the admin area still opens.

## Admin routes (`role: admin`)

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/v1/admin/clients` | `q` (name, email or phone) | `{ clients: Client[] }` |
| GET | `/v1/admin/clients/:id` | | `{ client: Client, bookings: Booking[] }` |
| GET | `/v1/admin/schedule` | `from`, `to` | `{ sessions: (Session & { attendees: { clientId, name }[] })[] }` |
| POST | `/v1/admin/clients/:id/sms` | `{ body }` | `202 { queued: true }` |
| GET | `/v1/admin/blog` | | `{ posts: AdminBlogPostSummary[] }`, last edited first |
| POST | `/v1/admin/blog` | A post (below) | `201 AdminBlogPost`, a draft |
| GET | `/v1/admin/blog/:id` | | `AdminBlogPost` |
| PATCH | `/v1/admin/blog/:id` | `updatedAt`, and any of the post's fields | `AdminBlogPost`; the status stays as it is |
| DELETE | `/v1/admin/blog/:id` | | `204` |
| POST | `/v1/admin/blog/:id/publish`, `/v1/admin/blog/:id/unpublish` | `updatedAt` | `AdminBlogPost` |

## Blog

A post is written as:

| Field | Rules |
|---|---|
| `title` | Required, up to 200 characters |
| `contentHtml` | Required (may be empty), up to 500,000 characters, and 900,000 bytes once sanitized |
| `authorName` | Required, up to 120 characters |
| `slug` | Up to 100 characters. Without one, a new post gets one from its title, suffixed `-2`, `-3` until free. A slug in use returns `409 conflict` |
| `excerpt` | Up to 500 characters |
| `coverImageUrl` | A full http(s) URL, or `null` |
| `tags` | Up to 20, each up to 50 characters |
| `metaTitle`, `metaDescription` | SEO overrides, up to 200 and 500 characters, or `null` |

The API sanitizes the HTML on every write. It keeps headings, paragraphs, lists, links (with `rel="noopener"`), bold, italic, underline, strikethrough, quotes, code, tables, rules and images with captions. URLs can be http, https, mailto (links only) or relative; a relative URL is a path on the marketing site.

`updatedAt` is the post's value as last read. If the post has changed since, the route returns `409 conflict` and changes nothing.

## Payments

Payments run through RepFlow. Each studio connects its own processor (Stripe today) in RepFlow's settings, so this project holds no processor keys, no webhooks and no card data.

`POST /v1/checkout` resolves the caller's RepFlow client and asks RepFlow for a hosted checkout page for the offering. The app opens the returned `url`. When the client pays, the processor notifies RepFlow, which records the sale and grants the package; the next `GET /v1/me` shows it. If the studio has not connected a processor, the call returns `409 conflict`.

`returnUrl` is where the browser lands after paying or cancelling. Without one, it is the web app's root (`WEB_BASE_URL`). The API adds a `checkout` query parameter, replacing any already there, so the page can tell the outcome apart:

| Outcome | Return URL |
|---|---|
| Paid | `returnUrl` with `checkout=success`, e.g. `http://localhost:3410/?checkout=success` |
| Cancelled | `returnUrl` with `checkout=cancelled` |

`checkout=success` means the client finished paying. The package appears once RepFlow records the payment, usually by the next `GET /v1/me`.

- **Web:** an http(s) URL on one of the API's allowed web origins (`CORS_ORIGINS` or `WEB_BASE_URL`). Any other origin returns `400 bad_request`.
- **Mobile:** an app deep link whose scheme is in `APP_URL_SCHEMES` (default `com.example.templatestudio`), e.g. `com.example.templatestudio://checkout`. Processors only redirect to http(s), so the API hands RepFlow `${PUBLIC_API_URL}/v1/checkout/return?to=<encoded deep link>`, which redirects to the deep link with its `checkout` parameter, e.g. `com.example.templatestudio://checkout?checkout=cancelled`. Any other scheme returns `400 bad_request`.

| Method | Path | Query | Response |
|---|---|---|---|
| GET | `/v1/checkout/return` | `to` (an app deep link) | `302` to `to` when its scheme is in `APP_URL_SCHEMES`, otherwise `400 bad_request` |

## Dev

`GET /v1/dev/sms` (only when `APP_ENV=local`) proxies the RepFlow mock's outbox so you can see texts that would have been sent.
