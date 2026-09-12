# Rizik Finance — Premium Cloud v8

A responsive personal-finance web app using Supabase + HTML/CSS/JS. It supports private per-user cloud records, profiles, budgets, bills, recurring records, calendar, reports, savings goals, net worth, backups, PWA installation and more.

## Important: what is production-ready vs. future-ready
- Production-ready: Supabase authentication, user-isolated core records with RLS, profiles/avatar storage, income/expense/payment editing, savings goals, monthly/year selector, budgets, bills, recurring rules, calendar, reports, CSV/PDF export, PWA installation.
- Future-ready but requires a server-side layer: true browser push notifications, real family shared-wallet permissions, and a privileged admin console. Do not expose a Supabase service-role/secret key in this static app.
- Backup restore intentionally restores local demo/browser data only; it does not silently overwrite cloud data.
- Multi-currency fields are stored per record. Dashboard totals are currently displayed in the selected base currency only when values are already comparable; no live FX conversion is performed.

## Supabase setup
1. Run the included `supabase-schema.sql` once in Supabase SQL Editor.
2. Confirm tables: `transactions`, `savings_goals`, `profiles`, `budgets`, `bills`, `recurring_rules`, `net_worth_items`, `family_members`, `user_settings`.
3. Confirm Storage bucket: `profile-avatars`.
4. In Supabase Authentication → URL Configuration, set the Site URL to the exact HTTPS production URL after deployment and add the same URL under Redirect URLs.
5. Keep only the project URL + publishable key in `config.js`. Never expose `service_role` or `sb_secret_...` keys.

## Local run
From the `rizikfull` folder:

`python -m http.server 3000`

Then open `http://localhost:3000`.

## Publish for everyone
This folder is static-hosting ready. Recommended beginner flow:
1. Create a free account on a static HTTPS host such as Netlify, Vercel, Cloudflare Pages, or GitHub Pages.
2. Upload/deploy the contents of this `rizikfull` folder.
3. Copy the HTTPS production URL.
4. Supabase → Authentication → URL Configuration → set Site URL to that HTTPS URL and add it to Redirect URLs.
5. Test Sign Up, email confirmation, Sign In, profile picture, and a test transaction.
6. Optional: connect a custom domain through the hosting provider.

## PWA / install
PWA installation requires HTTPS (localhost also works for development). On supported browsers, use the Install App prompt/address-bar install control. iPhone/iPad uses Safari → Share → Add to Home Screen.

## Monetization options
The app itself does not automatically generate income just because people use it. Possible business models include:
- Free + Pro subscription
- Family/household paid plan
- Premium reports/export/automation
- Optional non-intrusive advertising
- Business/team version
- White-label finance tracker for organizations

If charging users or showing ads, add clear pricing, terms, privacy disclosures, and a compliant payment/ad provider. Never sell or share users' private financial records.


## v7 Savings-first upgrade

Rizik Finance v7 adds a dedicated **Save More / Savings Command Center** designed around one goal: make saving easier before discretionary spending.

- Monthly savings target (default 5,000 BDT)
- Minimum savings-rate target
- Payday planning
- Emergency-fund target
- No-spend-day target
- Safe daily spending ceiling
- Savings-plan progress
- Category leak detector with a 10% cut suggestion
- Savings ladder: starter buffer, 1-month essentials, 3-month safety net
- Dashboard Money Coach card with an actionable suggestion

### v7 database update

Run the new v7 `ALTER TABLE` statements at the bottom of `supabase-schema.sql` once in Supabase SQL Editor. Existing rows are preserved.

### Important

The app does not move money between bank accounts. Savings targets are planning controls; actual transfers should be made through your bank/mobile wallet.
