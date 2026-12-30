# API contract (v1)

The web app, the marketing site and both mobile apps talk only to this API. The API talks to RepFlow (clients, bookings, offerings, payments, SMS) and to Firestore (account links and blog posts).

- Base URL locally: `http://localhost:8810` (Android emulator: `http://10.0.2.2:8810`).
- JSON in and out, camelCase fields, ISO 8601 timestamps with offset.
- Signed-in routes take `Authorization: Bearer <Firebase ID token>`.
- Errors: `{ "error": { "code": "not_found", "message": "Human readable" } }` with a matching HTTP status. Codes: `bad_request`, `unauthenticated`, `forbidden`, `not_found`, `conflict`, `upstream_error`, `unavailable` (the deployment's RepFlow connection is not set up: no app key, in which case only health, leads and the blog work, or RepFlow refused the key or location), `internal` (an unexpected failure, status 500).
- An account is a client, staff, or an admin. Staff are people on the location's team in RepFlow, and their role's permissions decide which areas they can open. An admin has the Firebase custom claim `role: admin` and every area.

## Types

```ts
type Money = { amount: number; currency: string }        // amount in minor units (cents)

type PaymentPlan = { installments: number; amount: Money }   // `amount` each month

type Business = { name: string; timezone: string; phone: string | null; email: string | null }

type Offering = {
  id: string
  name: string
  kind: "intro" | "class_pack" | "membership" | "appointment"
  description: string | null
  price: Money
  interval: "week" | "month" | "year" | null   // how often a membership charges `price`; null = one payment
  paymentPlan: PaymentPlan | null              // paying in monthly installments instead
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

type ClientPackage = {
  id: string                     // the checkout's id, for a package bought at checkout
  offeringId: string
  name: string
  remainingSessions: number | null
  expiresAt: string | null
  renews: boolean | null         // whether a running membership renews; null for anything else
  renewsAt: string | null        // the next charge, or the end of a canceled membership
}

type Membership = {              // what the client holds, in words RepFlow writes for them
  state: "starting" | "active" | "canceling" | "past_due" | "paused" | "ended"
  name: string | null
  label: string
  detail: string | null
  action: "none" | "update_card" | "contact"
  canUpdateCard: boolean         // the processor's card page can open
}

type Client = {
  id: string                     // RepFlow client id
  firstName: string
  lastName: string | null
  email: string | null
  phone: string | null
  status: "lead" | "trial" | "member" | "inactive"
  packages: ClientPackage[]
  membership: Membership | null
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

type Area = "clients" | "messages" | "schedule" | "packages" | "team" | "blog"

type Me = {
  uid: string
  email: string | null
  displayName: string | null
  role: "admin" | "staff" | "client"
  areas: Area[]                  // the parts of the staff area this person can open
  staff: { id: string; roleName: string } | null
  client: Client | null
  clientLink: {
    status: "linked" | "no_email" | "verify_email" | "needs_help" | "unlinked" | "none"
    message: string | null       // what to tell a client who is not linked; null for staff and admins
  }
}

type Account = { uid: string; email: string | null; displayName: string | null }

type TeamMember = { id: string; name: string; email: string; roleName: string; active: boolean; areas: Area[]; account: Account | null }

type AdminPackage = {
  id: string
  name: string
  description: string | null
  billing: "one_time" | "recurring"
  interval: "week" | "month" | "year" | null
  price: Money | null            // null = staff give it and nobody buys it online
  paymentPlan: PaymentPlan | null
  sessions: number | null
  durationDays: number | null
  coversAll: boolean             // it books every service, else those in `serviceIds`
  serviceIds: string[]
  listed: boolean                // clients see it for sale
  active: boolean                // false once archived
  onlineSale: "ready" | "pending" | "changed" | "error" | "off" | "no_price" | "hidden_price"
  onlineSaleError: string | null
  updatedAt: string
}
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
| DELETE | `/v1/me` | | `204`; closes the account |
| POST | `/v1/me/link` | `{ code }` | `Me`, linked to the person the code names |
| PATCH | `/v1/me/packages/:id` | `{ renews }` | `Me`; `false` cancels a membership at the end of the paid period, `true` keeps it |
| POST | `/v1/me/payment-portal` | `{ returnUrl? }` | `{ url }`: the processor's page for changing the card |
| GET | `/v1/me/bookings` | | `{ bookings: Booking[] }` upcoming first |
| POST | `/v1/bookings` | `{ sessionId }` | `201 Booking` (`409 conflict` when full, already booked or already started) |
| DELETE | `/v1/bookings/:id` | | `204` (only the caller's own booking) |
| POST | `/v1/checkout` | `{ offeringId, returnUrl?, installments? }` | `{ url, checkoutId }`; open `url` in a browser. `installments` picks the payment plan |

### Account links

An account is linked to one RepFlow client, one staff member, or both. RepFlow keeps the links and does the matching. `GET /v1/me` links an account the first time it is called:

1. If the account's verified email belongs to someone on the team, the account is linked to them.
2. If it belongs to one client, the account is linked to that client.
3. If it belongs to nobody, RepFlow creates a lead named from the Firebase display name. Staff and admins get no lead.

An email is verified when the ID token says `email_verified`, which is always true for Google and Apple. `clientLink.status` says why an account has no client:

| Status | Meaning | Way out |
|---|---|---|
| `no_email` | The account has no email | A personal link |
| `verify_email` | The email is not verified | Verify it, then call `GET /v1/me` again |
| `needs_help` | RepFlow could not tell which client it is, e.g. two share the email | A personal link, or staff choose the client |
| `unlinked` | Staff removed the link | As above |
| `none` | Someone on the team, or an admin, with no client record | A personal link, if they need one |

A **personal link** is `<web app>/link?link_code=…`. Whoever signs in with it is linked to the person it was made for, whatever their email. It works once and expires after 14 days. The web app sends its code to `POST /v1/me/link`.

The other signed-in routes return `400 bad_request` saying why when the account has no client. While RepFlow cannot answer, an admin gets `client: null`, so the blog still opens.

`DELETE /v1/me` cancels upcoming bookings, stops any membership from renewing, removes the links and deletes the Firebase account. RepFlow erases a client who only signed up, and keeps one with purchases or bookings.

## Staff routes

Each route needs an area. A missing one returns `403 forbidden`.

| Area | RepFlow permission (any of) |
|---|---|
| `clients` | `inbox`, `pipeline`, `manage_clients` |
| `messages` | `inbox` |
| `schedule` | `calendar`, `manage_schedule` |
| `packages` | `manage_packages` |
| `team` | `manage_staff` |
| `blog` | `marketing` |

Roles are created in RepFlow, custom ones included. A changed role takes effect within a minute.

| Method | Path | Area | Body / query | Response |
|---|---|---|---|---|
| GET | `/v1/admin/clients` | `clients` | `q` (name, email or phone) | `{ clients: Client[] }` |
| GET | `/v1/admin/clients/:id` | `clients` | | `{ client: Client, bookings: Booking[], account: Account \| null }` |
| POST | `/v1/admin/clients/:id/invite` | `messages` | | `201 { url, expiresAt }`, a personal link |
| POST | `/v1/admin/clients/:id/sms` | `messages` | `{ body }` | `202 { queued: true }` |
| GET | `/v1/admin/accounts` | `messages` | | `{ accounts: (Account & { status: "needs_help" \| "unlinked" })[] }`, waiting for a client |
| POST | `/v1/admin/accounts/:uid/client` | `messages` | `{ clientId }` | `204`; `409 conflict` when another account has the client |
| DELETE | `/v1/admin/accounts/:uid/client` | `messages` | | `204` |
| GET | `/v1/admin/schedule` | `schedule` | `from`, `to` | `{ sessions: (Session & { attendees: { clientId, name }[] })[] }` |
| GET | `/v1/admin/packages` | `packages` | | `{ packages: AdminPackage[], services: { id, name, kind }[] }` |
| POST | `/v1/admin/packages` | `packages` | A package (below) | `201 AdminPackage` |
| PATCH | `/v1/admin/packages/:id` | `packages` | `updatedAt`, and any of the package's fields except `billing` | `AdminPackage` |
| GET | `/v1/admin/team` | `team` | | `{ team: TeamMember[] }` |
| POST | `/v1/admin/team/:id/invite` | `team` | | `201 { url, expiresAt }`, a personal link |
| DELETE | `/v1/admin/team/:id/account` | `team` | | `204`; `403` when the person's role allows more than the caller's |
| GET | `/v1/admin/blog` | `blog` | | `{ posts: AdminBlogPostSummary[] }`, last edited first |
| POST | `/v1/admin/blog` | `blog` | A post (below) | `201 AdminBlogPost`, a draft |
| GET | `/v1/admin/blog/:id` | `blog` | | `AdminBlogPost` |
| PATCH | `/v1/admin/blog/:id` | `blog` | `updatedAt`, and any of the post's fields | `AdminBlogPost`; the status stays as it is |
| DELETE | `/v1/admin/blog/:id` | `blog` | | `204` |
| POST | `/v1/admin/blog/:id/publish`, `/v1/admin/blog/:id/unpublish` | `blog` | `updatedAt` | `AdminBlogPost` |

## Packages

A package lives in RepFlow. Creating or changing one here writes it there, and RepFlow adds it to the studio's payment processor.

| Field | Rules |
|---|---|
| `name` | Required, up to 120 characters |
| `billing` | Required: `one_time` or `recurring`. Fixed once the package exists |
| `description` | Up to 4,000 characters |
| `interval` | `week`, `month` or `year`, for `recurring` |
| `price` | `Money`, or `null` for a package that is not sold online |
| `paymentPlan` | `{ installments, amount }`, 2 to 24 monthly payments of `amount` minor units, or `null` |
| `sessions`, `durationDays` | At least 1, or `null` for unlimited and no end |
| `coversAll`, `serviceIds` | What it books |
| `listed` | Whether clients see it for sale |
| `active` | Only when changing one: `false` archives it |

`POST` takes an `Idempotency-Key` header; repeating a key returns the package it created. `PATCH` returns `409 conflict` when the package has changed since `updatedAt`.

`onlineSale` says whether people can pay for it now: `ready`, `pending` or `changed` while the processor catches up, `error` with `onlineSaleError`, `off` when the studio has no processor connected, `no_price`, and `hidden_price` when RepFlow hides the price until checkout, which keeps the package out of `GET /v1/offerings`.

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

`POST /v1/checkout` resolves the caller's RepFlow client and asks RepFlow for a hosted checkout page for the offering. The app opens the returned `url`. When the client pays, the processor notifies RepFlow, which records the sale and grants the package under the id `checkoutId`. An app can ask for `GET /v1/me` until a package with that id appears. If the studio has not connected a processor, the call returns `409 conflict`.

`returnUrl` is where the browser lands after paying or cancelling. Without one, it is the web app's root (`WEB_BASE_URL`). The API adds a `checkout` query parameter, replacing any already there, so the page can tell the outcome apart:

| Outcome | Return URL |
|---|---|
| Paid | `returnUrl` with `checkout=success`, e.g. `http://localhost:3410/?checkout=success` |
| Cancelled | `returnUrl` with `checkout=cancelled` |

`checkout=success` means the client finished paying. The package appears once RepFlow records the payment, usually by the next `GET /v1/me`.

- **Web:** an http(s) URL on one of the API's allowed web origins (`CORS_ORIGINS` or `WEB_BASE_URL`). Any other origin returns `400 bad_request`.
- **Mobile:** an app deep link whose scheme is in `APP_URL_SCHEMES` (default `com.example.templatestudio`), e.g. `com.example.templatestudio://checkout`. Processors only redirect to http(s), so the API hands RepFlow `${PUBLIC_API_URL}/v1/checkout/return?to=<encoded deep link>`, which redirects to the deep link with its `checkout` parameter, e.g. `com.example.templatestudio://checkout?checkout=cancelled`. Any other scheme returns `400 bad_request`.

`POST /v1/me/payment-portal` takes the same `returnUrl`, and the processor's card page returns to it without a `checkout` parameter.

| Method | Path | Query | Response |
|---|---|---|---|
| GET | `/v1/checkout/return` | `to` (an app deep link) | `302` to `to` when its scheme is in `APP_URL_SCHEMES`, otherwise `400 bad_request` |

## Dev

`GET /v1/dev/sms` (only when `APP_ENV=local`) proxies the RepFlow mock's outbox so you can see texts that would have been sent.
