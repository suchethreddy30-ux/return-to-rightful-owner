# FindBack — plan

A mobile-first lost and found app for campuses and events. Reports are matched automatically, ownership is checked with questions only the owner can answer, and items are handed back through a mediator desk.

## How an item moves

```text
Report  ->  Deposit with mediator  ->  Match  ->  Ownership questions
        ->  Approval (mediator; admin for valuables and ID cards)
        ->  Pickup with one-time code  ->  Closed
```

Rules that hold at every step:

- A match score only suggests a pairing. Release always needs passed ownership questions plus a person's approval.
- Public listings show category, colour, rough area and date only. Serial numbers, contents, engravings and photos of identifying marks stay private.
- Owner and finder never see each other's name, email or phone. All contact goes through the mediator desk.
- Valuables and ID cards cannot be approved by a mediator alone; an admin must sign off.
- Every custody change (received, moved, approved, handed over, disputed) is written to a log that cannot be edited.

## Roles

- User: reports lost and found items, answers ownership questions, picks up with a code.
- Mediator: receives deposits, reviews claims, hands items over against the one-time code.
- Admin: resolves disputes, approves valuables and ID cards, manages mediators, controls demo mode.

## Pages

Built in this first step:

| Page | Who | What it shows |
| --- | --- | --- |
| Landing `/` | Everyone | "Lost something?" and "I found something" as the two main actions, how it works in plain steps, where the desk is, sample claim tags |
| Login `/auth` | Everyone | Email with one-time code, then a face photo step for new accounts; three "Try as User / Mediator / Admin" buttons when demo mode is on |
| User dashboard `/dashboard` | User | My lost reports, my found reports, possible matches waiting for my answers, pickup codes ready |
| Mediator dashboard `/desk` | Mediator | Items to receive, items in custody, claims to review, pickups due today |
| Admin dashboard `/admin` | Admin | Open disputes, valuables and ID cards awaiting approval, custody log, demo mode switch and "Reset demo data" |

The dashboards in this step show real rows from the database (demo rows for demo accounts) but their actions (report, deposit, answer, approve, hand over) arrive in later steps.

Later steps, not built now:

- Report lost / report found forms with photo upload
- Item detail and public browse list
- Deposit and receive at the desk
- Automatic matching
- Ownership questions and claim review
- Pickup code and handover
- Disputes
- Notifications

## Design system

- Colours: warm off-white paper background, deep green for primary actions, mustard for highlights and tag strings, ink-dark text, muted clay red for warnings.
- Type: Fraunces (serif) for headings, IBM Plex Sans for body, IBM Plex Mono for tag numbers and pickup codes.
- Layout: left-aligned, uneven two-column sections on wide screens, single column on phones, thin 1px borders, almost no shadow, small corner radius.
- Claim tag card: paper-coloured card with a punched hole and clipped corners, a tag number in mono type, a stamped status ("Held at desk", "Awaiting answers", "Ready for pickup").
- Copy: short and plain. No hype wording, no testimonials, no statistics, no emoji.
- A simple tag-shaped logo mark, also used as the browser tab icon.

## Database design

```text
profiles ─┬─ user_roles
          ├─ profile_private
          ├─ items ──┬─ item_private
          │          ├─ item_photos
          │          └─ custody_events
          ├─ matches ── claims ── claim_answers
          │                 └─ pickup_codes
          └─ disputes
locations        app_settings
```

| Table | Purpose | Who can read |
| --- | --- | --- |
| `profiles` | Display name, campus/event, demo flag | Owner; mediators and admins |
| `profile_private` | Phone, contact email, face photo path | Owner; admins. Never the other party |
| `user_roles` | Role per account (user, mediator, admin), separate from profiles | Owner reads own; only admins change |
| `locations` | Desks and campus areas | Everyone signed in |
| `items` | Lost or found report: kind, category, colour, rough area, date, status, high-value flag, reporter, holding desk | Reporter; mediators; admins. Public list goes through a limited view |
| `item_private` | Serial number, contents, identifying marks, exact spot | Reporter; mediators; admins |
| `item_photos` | Photo paths in private storage, with a "safe to show" flag | Same as item; only safe photos in public view |
| `matches` | Lost item, found item, score, reasons, status | Mediators and admins; each party sees only their own side |
| `claims` | A person claiming a found item, status, approver, admin approval when required | Claimant; mediators; admins |
| `claim_answers` | Ownership questions and the claimant's answers | Claimant; mediators; admins. Never the finder |
| `pickup_codes` | Hashed one-time code, expiry, used time | No direct reads; checked on the server only |
| `custody_events` | Append-only log: item, action, from, to, by, time, note | Mediators and admins; no edits or deletes for anyone |
| `disputes` | Raised on a claim, notes, resolution | Parties; admins |
| `app_settings` | Demo mode on/off | Everyone reads; only admins change |

Statuses for an item: reported, deposited, matched, verifying, approved, ready for pickup, closed, disputed.

## Demo login

- Three seeded accounts: demo user, demo mediator, demo admin, all marked as demo.
- "Try as …" asks the server for a session for that seeded account only. No one-time code, no face photo, and no password ever reaches the browser. The buttons cannot sign in any other account.
- Every data table carries a demo flag. Server rules allow a demo account to see and change demo rows only, and a real account real rows only, so the two never mix.
- All demo people, items and places are fictional.
- "Reset demo data" (demo admin or real admin) wipes demo rows and re-creates the starting set.
- A real admin can switch demo mode off; the buttons disappear and the server refuses demo sign-ins.

## Build order for this step

1. Design system: colours, fonts, buttons, form fields, claim tag card, status stamp, logo and tab icon.
2. Landing page.
3. Lovable Cloud: tables above with their access rules, roles, demo seed data.
4. Login with emailed one-time code and the face photo step for new accounts.
5. Demo login, reset and on/off switch.
6. User, mediator and admin dashboards, each locked to its role.
7. Tests for the rules: role gating, demo/real separation, demo sign-in refused when demo mode is off.

## Technical details

- TanStack Start routes; protected pages under `_authenticated/`, with role checks on the server for each dashboard's data.
- Roles: `app_role` enum, `user_roles` table, `has_role()` security-definer function used in every policy.
- Demo isolation: `is_demo` column on every table plus an `is_demo_user()` security-definer function; each policy adds `is_demo = is_demo_user()`.
- Demo session: public server function checks `app_settings.demo_mode`, accepts only one of three fixed role names, and mints a session for the matching seeded account with the admin client; the browser then sets that session.
- Public listing: a view exposing only safe columns, no direct anon access to `items`.
- `custody_events`: insert-only grants, no update/delete policies; rows written by a trigger on item status or holder change.
- `pickup_codes`: store a hash only; verification in a server function (later step).
- Photos and face photos in private storage buckets with signed URLs.
- Matching and question generation (later step) through the Lovable AI Gateway from server functions.

## Open points

- Face photo: planned as a single photo taken at first sign-in, stored privately, shown to the mediator at pickup for a visual check. No automated face recognition. Say so if you want it handled differently or left out.
- Sign-in for real accounts uses an emailed one-time code. Phone codes would need an SMS provider.
