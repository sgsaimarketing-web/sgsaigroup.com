# SGS AI Group V1.3 RC1 — consolidated staging candidate

Sources: GitHub main snapshot commit 632e78a6e94b62af360dadf7ea245ca5e2b47fb8 and audited Google AI Studio export. GitHub's published content JSON, SEO document, original assets and public configuration match the Studio candidate; retained the candidate's more recent CMS implementations rather than reverting to older source. Reinstated the GitHub-only Production Configuration panel, using the active Supabase access token, and preserved the GitHub bun.lock. The npm package lock remains the audited candidate version; use npm ci / npm run build for consistency. No production changes were made.

Additional safeguards:
- Revision hash required for existing remote drafts on save and discard (explicit force overwrite remains available).
- Stale save after another session publishes/discards requires reload or explicit override.
- Express local content/draft/export mutation endpoints disabled in production (Cloudflare Worker + Supabase architecture remains supported).
- Protected admin diagnostics and health endpoint explicitly routed to Worker.
- Internal AI Studio artifacts and private runtime draft/catalog data ignored by Git.
- Original public content JSON and media preserved. No compiled dist or node_modules included.

## Verification
Clean npm install, TypeScript check, 120 automated tests, Vite production build, production npm audit (0 reported vulnerabilities), CI scanner: passed. Disposable PGlite 0.6.3 PostgreSQL engine tested both an upgrade from the GitHub schema and clean canonical schema using mock Supabase auth/storage roles, not a production Supabase project. Admin draft creation/publish/discard, missing/stale revision checks, non-admin draft rejection, direct admin live insert rejection and anonymous live read checked. Real Supabase-managed authentication, storage API, Cloudflare, Resend, Turnstile, GTM, browser visuals and performance remain to be tested.

## Safe rollout
1. Back up production database and storage assets separately, inspect applied migration history.
2. Use a disposable Supabase project or isolated staging database. Apply only missing migrations in this dependency order (not filename lexicographic order):
   - existing GitHub/base schema if staging is empty; alternatively canonical schema.sql for a fresh database, then contact migration.
   - 20261130_contact_enquiries.sql
   - 20261216_phase1_atomic_publish_and_50mb_bucket.sql
   - 20261217_phase2_media_library_and_strict_publish.sql
   - 20261217063000_phase2_2_security_hardening.sql
   - 20261217070000_phase3_draft_concurrency_and_hardening.sql
   Do not blindly re-run already-applied migrations or reset production. If earlier files were applied, reconcile migration history before rollout; the Studio exports used mixed timestamp lengths and renamed an unapplied migration. The candidate assumes Phase 3 has not been applied in production.
3. Extract the ZIP and copy its contents into a local clone checked out to release/v1.3-rc1. Preserve .git and do not commit local credentials, uploads generated at runtime, or private drafts. Review the diff before committing. Do not push to main.
4. Configure Cloudflare preview with isolated Supabase credentials and safe test email recipients. Run npm ci and npm run build. Validate public and admin functionality.
5. Merge only after explicit approval; coordinate database and app deployment to avoid incompatible RPC signatures. Retain the prior Git commit and database backup; rollback must preserve current data. For an emergency app rollback, database RPC compatibility must also be verified.
