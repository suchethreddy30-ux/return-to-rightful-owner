<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## FindBack project rules

- Demo/real separation: every data table has `is_demo`, and every RLS policy includes `is_demo = (select public.is_demo_user())`. Why: demo accounts must never read or change real rows. New tables and policies follow the same pattern.
- Roles live only in `public.user_roles` and are never writable from the browser; check them with `has_role()` / `is_staff()`. Why: prevents privilege escalation.
- Demo sign-in goes only through `createDemoSession` in `src/lib/demo.server.ts` (fixed list of seeded accounts, refused when `app_settings.demo_mode` is off). Why: it is a public endpoint that mints sessions.
- Demo seed data lives in the SQL function `public.reset_demo_data()` (service role only), not in app code. Why: reset must be atomic and identical every time.
- Release rules (answers + mediator approval, admin approval for ID cards/valuables) and the custody log are enforced by database triggers (`guard_claim`, `log_custody_event`); UI checks are extra. Why: no code path may bypass them.
- `pickup_codes` has no grants or policies for app users; verify codes in server functions only. Store hashes, never codes.
- Dashboards read with the browser client under RLS inside `_authenticated/` (client-rendered); page-level role checks use `canOpen` in `src/lib/roles.ts` and are UI only.
- Tables currently grant SELECT only to signed-in users (plus profile edits); add narrow write policies per feature. Why: writes arrive with later steps.
- Styling: semantic tokens in `src/styles.css`; item cards use `ClaimTag` / `StatusStamp` from `src/components/claim-tag.tsx`. Why: one paper-tag look everywhere.
- Real sign-in is an emailed link (`signInWithOtp`); a typed code needs custom auth emails on a sender domain first.
