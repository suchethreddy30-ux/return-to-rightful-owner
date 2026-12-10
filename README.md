# Return To Rightful Owner

Build "FindBack", a mobile-first Lost & Found web app for campuses and events, using React, Tailwind and Lovable Cloud (database, auth, storage, server functions) with Lovable's built-in AI.

PROBLEM: Lost and found reports are kept separately and matched by hand, and weak checks allow false claims.

SOLUTION: AI matches reports using photos, descriptions, time and location, verifies ownership, and returns items through a trusted mediator.

ROLES: User (reports lost and found items), Mediator (holds and delivers items), Admin (resolves disputes). Store roles in a separate table and enforce them with row-level security.

FLOW: Report > Deposit with mediator > AI match > Ownership questions > Approval > Pickup with one-time code > Closed.

RULES: A match score alone never releases an item. Private item details are never shown publicly. Owner and finder never see each other's contacts. Valuables and ID cards need admin approval. Log every custody change.

DESIGN: It must look designed by a person for a real campus help desk.

- Warm off-white background, deep green primary, mustard accent

- A serif for headings and a clean sans-serif for body text

- Left-aligned, slightly asymmetric layouts, thin borders, little shadow

- Item cards styled like paper claim tags

- Short, plain copy such as "Lost something?" and "I found something"

- No purple gradients, glowing blobs, glass effects, emoji icons, "AI-powered" hype, fake testimonials or invented statistics

DEMO LOGIN: On the login page, add "Try as User", "Try as Mediator" and "Try as Admin" buttons. They skip OTP and face capture for seeded demo accounts only. Demo data is fictional, isolated from real data by server rules, resettable, and demo mode can be switched off.

First show me the plan, pages and database design. Then build only the design system, landing page, login, demo login and dashboards.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://return-to-rightful-owner.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/5ad93de2-3dd4-5849-b72c-48430d49ca2a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
