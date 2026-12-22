# Seed data

`business.json` describes the demo business that the RepFlow mock (`tools/repflow-mock`) loads at startup. Fields are snake_case, as in RepFlow.

| Key | Contents |
|---|---|
| `studio` | Name, timezone, phone and email. `npm run business:create` rewrites these. |
| `offerings` | One offering of each kind: `intro`, `class_pack`, `membership`, `appointment`. |
| `class_templates` | Weekly classes. `weekdays` are 0 (Sunday) to 6; `times` are local to the studio timezone. |
| `appointment_templates` | Weekly 1:1 slots, one bookable spot each. |
| `clients` | Demo clients. `client@template.test` is a member with a class pack. Package expiry is given in days from today. |

The mock generates sessions from the templates for the week behind and five weeks ahead of today, so there is always something to book. Restarting the mock resets bookings, purchases and new leads.

`npm run seed` (in `apps/api`) creates the matching Firebase emulator accounts: `admin@template.test` (admin) and `client@template.test`, both with password `template-123`.
