# Aurel Group · Sales Pro | Commercial Growth Intelligence

**Aurel Group / Aurel Intelligence** is a business growth and transformation consultancy. We identify hidden commercial value, build an evidence-led financial case, and deliver improvements that **increase revenue, reduce unnecessary operating costs and give people time back**. Technology and AI are tools to achieve those outcomes—not the consultancy's product or identity.

**Brand position:** AI Consulting | Business Streamlined  
**Brand phrase:** Automate. Accelerate. Intelligent Growth.  
**Commercial message:** Increase revenue. Reduce operating costs. Give your people time back.  
**Website:** https://aurelgroup.ai

**What this repository contains:** Aurel Sales Pro, the separate *internal business-development system* supporting the consultancy. Its prospecting, evidence, approvals, CRM, replies, To-Dos and audit-to-contract pipeline do not define Aurel's service offering. It is intended for multiple industries; **UK hospitality groups are the initial discovery campaign**, not a permanent sector restriction.

## UK trades workspace

Trade calls opens after sign-in. The Aurel database holds the research, the partner allowlist and individual screening results. Never commit those records, private keys or exports here. The campaign is separate from earlier opportunities. Use Other campaigns for history.

The first conversation tests a business process. A free Business Performance Review examines one example and the cost of the problem. Agree a paid scope separately if warranted. Record the review, proposal and cumulative cash received independently.

### Access and controls

- Run the trade migrations against the existing Sales Pro schema. A fresh project also needs the current company research fields. Confirm migrations against the live schema before provisioning a separate environment.
- Use confirmed email identities. The director requires prior CRM admin membership as well as an approved operator entry. The restricted caller uses only the private operator allowlist. Do not add a caller to the legacy general membership table.
- The director can review research and assign firms. One caller owns a firm at a time. Sales Pro checks the exact number, both registers, objections, pool, launch date and assignment before showing it.
- Download numbers through Screening desk and return a three-column list with exact phone, TPS and CTPS results. Use the register date and supplier reference. Keep the original report securely. Any Yes blocks a call. Unknown or conflicting results stop the import. Refresh expiring records before the 28-day limit and record every objection immediately.
- A public phone, headcount or trade code cannot establish a business problem. Keep numeric payroll separate from website claims, including contractors. Use trade evidence and dates when qualifying a prospect.
- Trade discovery requires explicit enablement, the trades setting and Companies House credentials. It is capped at 15 on UK weekdays. Discovery never approves a contact or adds it to a live phone queue. Leave email sending disabled until the separate approval, delivery and reply flows have been tested.
- Run `node tests/check.mjs` with Node 22.13+ for the offline checks. Run `node tests/trades.mjs` for screening input checks. No prospect data is required.

## Provision and deploy

**1. GitHub repository** Source is maintained in `samtuppen6-sketch/aurelgroup`. Check repository visibility. Keep all private records and credentials outside source control. Preserve all directories (`public/`, `supabase/`, `.github/workflows/`, `tests/`).

**2. Supabase project — created**: Dedicated Aurel project `kfgjlupwiirmaoatgeid` in London (`eu-west-2`). Migrations `20261008141223_aurel_sales_pro_initial.sql` and `20261008141435_aurel_security_hardening.sql` have been applied. All 12 Aurel business tables have RLS enabled. Do not re-run these migrations manually or apply them to existing other companies' databases; negative-access and end-to-end login tests remain pending.

**3. First director membership**: Sign up by magic link from the app, then, as a project administrator in SQL Editor, grant access only to the resulting verified Auth user's ID:

```sql
insert into public.aurel_members(user_id, role)
select id,'director' from auth.users where lower(email) = 'sam@aurelgroup.ai'
on conflict (user_id) do update set role='director';
```

You must configure Supabase Auth → URL Configuration → Site URL and redirect allowlist to match the final Cloudflare Pages URL. Disable unrestricted signup as appropriate and require only invited staff. Never rely on a guessed user ID.

**4. Edge Functions**: Deploy `aurel-discover`, `aurel-research`, `aurel-mailer`, `aurel-replies`. Preserve the shared `_shared/common.ts` relative import directory. Functions are intended for the new Aurel project only. For `aurel-mailer`, use JWT verification enabled. For `aurel-discover` and `aurel-replies` with GitHub Actions custom `x-aurel-job-key` authentication, disable gateway JWT verification while retaining the internal JWT-or-secret verification in code. `aurel-research` uses JWT verification enabled. Supabase CLI example, run from repository root:

```bash
supabase link --project-ref YOUR_AUREL_PROJECT_REF
supabase db push
supabase functions deploy aurel-mailer --verify-jwt
supabase functions deploy aurel-research --verify-jwt
supabase functions deploy aurel-discover --no-verify-jwt
supabase functions deploy aurel-replies --no-verify-jwt
```

**5. Server-only secrets** (in new Aurel Supabase Edge Function environment):

```
COMPANIES_HOUSE_API_KEY=...                 # obtained from Companies House developer portal
AUREL_JOB_KEY=...                            # 32+ random cryptographic characters
AUREL_GMAIL_CLIENT_ID=...
AUREL_GMAIL_CLIENT_SECRET=...
AUREL_GMAIL_REFRESH_TOKEN=...                # OAuth token with correct Gmail read/send scopes
```

The runtime automatically provisions `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Never put the listed values in GitHub source files or Cloudflare public `config.js`.

**6. Cloudflare Pages — pending**: Create a NEW Pages project using private GitHub repository `samtuppen6-sketch/aurelgroup` and production branch `main`. Framework preset: None. Build command: none (leave blank). Root directory: `/`; output directory: `public`. The tracked `public/config.js` already contains this project's URL and safe browser **publishable** key. Never place service-role credentials or OAuth tokens in `public/`. Set custom hostname such as `sales.aurelgroup.ai` only when DNS and Supabase Auth redirects are configured.

**7. GitHub Actions scheduled sync**: Add repository secrets `AUREL_SUPABASE_FUNCTIONS_URL=https://PROJECT_REF.supabase.co/functions/v1` and the same `AUREL_JOB_KEY`. Enable GitHub Actions. Then switch on discovery in Aurel Sales Pro Settings only after Companies House credentials are configured. The schedule is UTC (07:30 UK winter / 08:30 British Summer Time), Monday–Friday. The worker prevents a second import for the same UK date. Manual runs also require the discovery switch and never send emails. Reply sync can also be triggered from the UI.

**8. Gmail and approvals**: Connect the **actual** `sam@aurelgroup.ai` mailbox via OAuth, providing refresh-token credentials for that mailbox. The mailer refuses to send if Gmail `users.me.profile.emailAddress` does not exactly match `sam@aurelgroup.ai`. Sign in as director; approve an individual email draft. Confirm the sender account, suppression logic, reply matching, and daily cap before flipping the outbound feature switch in Settings. Each approved email still requires a separate, explicit manual Send click.

## Release gate (must pass before claiming live)

- [x] Dedicated Supabase project, schema migrations installed, and RLS enabled for all 12 tables.
- [ ] Auth membership, real login and negative-access test.
- [x] Separate private GitHub repository; browser publishable-key configuration.
- [ ] Cloudflare Pages project, live login redirects and private-to-live smoke tests.
- [ ] Companies House source key test; active UK trade leads appear and deduplicate.
- [ ] Aurel-only Gmail OAuth identity test; never use LandBank or Rebase inbox credentials.
- [ ] Approved-test-email send, provider-message receipt, inbound reply creation and one linked To-Do task.
- [ ] UK PECR/GDPR processes: corporate status, suppression/opt-out, source, legitimate interests, privacy notice and record retention policy.
- [ ] GitHub Action schedule and secrets; weekday 15/day cap; failed runs visible.
- [ ] Mobile testing, duplicate-click testing, Cloudflare smoke test, error monitoring, backup and recovery.

## Local inspection

Run `python3 -m http.server 8765 --directory public` then browse `http://localhost:8765` to view configuration state. With a blank new project you cannot sign in until credentials are supplied; this is intentional. Source JS syntax test: `node --check public/app.js`.
