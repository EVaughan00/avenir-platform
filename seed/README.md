# Seed data

`business.json` describes the demo business that the RepFlow mock (`tools/repflow-mock`) loads at startup, in RepFlow's own concepts and snake_case fields. Weekdays are RepFlow's: Monday = 0 to Sunday = 6. Times are local to the location's time zone.

| Key | Contents |
|---|---|
| `location` | Id, name, slug, time zone, and whether payments are connected. `npm run business:create` rewrites the name, time zone, phone and email. RepFlow's public API does not serve the phone and email; they are the answers for creating the location in RepFlow. |
| `referral_program` | RepFlow's referral program (RepFlow `docs/referrals.md`): a friend gets 20% off their first package, and the referrer gets $25 off after the friend's first purchase. `share_url_template` points share links at the local web app. |
| `staff` | Staff members and their weekly appointment availability. |
| `offerings` | Bookable classes (with weekly `schedule` rules) and appointment types. `requires_entitlement` and `accepted_package_ids` decide which packages can book them; the Saturday class is free. |
| `packages` | What clients buy. One-time packages with `price_cents` are sold in the apps; the recurring membership has no price, so the apps do not list it. |
| `clients` | Demo clients with entitlements, given as days since they started and credits used. |

Demo clients:

| Client | Holds | Template status |
|---|---|---|
| Jordan Rivera, `client@template.test` | 10 Class Pack (7 left), one 1:1 coaching session | member |
| Priya Patel | Intro Week (2 left) | trial |
| Marcus Lee | Nothing, and no email | lead |
| Dana Brooks | An expired Intro Week | inactive |

Restarting the mock resets bookings, purchases and new clients. `npm run seed` (in `apps/api`) creates the matching Firebase emulator accounts, `admin@template.test` (admin) and `client@template.test`, both with password `template-123`, and links the client account to Jordan.
