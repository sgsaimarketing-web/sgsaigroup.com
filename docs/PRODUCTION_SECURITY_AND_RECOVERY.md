# SGS AI Group V1.3 — Production Security, Performance, SEO & Reliability Runbook

## 1. Production Architecture Overview
- **Domain**: `https://sgsaigroup.com` (apex domain enforced via permanent 301 redirect from `www.sgsaigroup.com`).
- **Hosting & Edge**: Cloudflare Pages / Workers (`worker.ts`, `wrangler.jsonc`, `public/_headers`).
- **Database & Storage**: Supabase Postgres (`site_content`, `site_content_versions`, `contact_enquiries`, `cms_media_assets`) + Supabase Storage (`cms-media` bucket with 50 MB video limit and strict mime/signature checks).
- **Email Delivery**: Resend (`enquiries@notify.sgsaigroup.com`) with idempotent notifications and admin retry queue.
- **Security & Bot Prevention**: Cloudflare Turnstile verification with host validation, replay protection, and 5-minute expiry.
- **Analytics & Conversion Tracking**: Google Tag Manager (`GTM-WM4RT2KF`) & GA4 with automated PII stripping and Consent Mode v2 compliance.

---

## 2. Cloudflare Dashboard Recommended Checklist
1. **SSL/TLS**: Set encryption mode to **Full (Strict)** with TLS 1.3 enabled.
2. **Security / WAF**:
   - Enable **Browser Integrity Check**.
   - Enable **Bot Fight Mode** (or Super Bot Fight Mode if available).
   - Rate limiting rule on `/api/enquiry`: limit POST requests to max 5 per IP per 10 minutes.
3. **Caching & Page Rules**:
   - Cache static assets (`/assets/*`) for 1 year with `stale-while-revalidate`.
   - Bypass edge cache for `/admin/*`, `/api/*`, and CMS draft endpoints (`no-store, private`).

---

## 3. Supabase Backup, Point-in-Time Recovery & Data Operations
- **Automated Backups**: Enable Supabase Daily Backups and Point-in-Time Recovery (PITR) in Supabase Dashboard -> Database -> Backups.
- **Manual Snapshot (pg_dump)**:
  ```bash
  pg_dump -h db.xyz.supabase.co -U postgres -d postgres -t public.site_content -t public.site_content_versions -t public.contact_enquiries -t public.cms_media_assets > sgs_cms_backup_$(date +%Y%m%d).sql
  ```
- **Disaster Recovery / Rollback Protocol**:
  1. If a published update introduces regressions, use the CMS Dashboard **Recent Live Publishes** panel to instantly restore any prior snapshot version # to draft, review, and re-publish.
  2. If database access is lost, restore public tables from the latest PITR snapshot without dropping `cms_media_assets` or storage objects.

---

## 4. Health Checks & Diagnostics Monitoring
- **Admin Diagnostics API**: Authenticated administrators can invoke `GET /api/admin/diagnostics` or Cloudflare Worker `/api/admin/diagnostics` to verify real-time connectivity across Supabase Public, Supabase Server Role, Enquiry Store, Turnstile Secret, Resend API key, and GTM Container ID.
- **Public Health Check**: `GET /api/health` returns `{ ok: true, status: 'healthy', service: 'sgs-ai-group-web', timestamp }` without exposing internal secrets or PII.

---

## 5. Environment Variables Reference (Names Only)
- `SUPABASE_URL` / `VITE_SUPABASE_URL`
- `SUPABASE_ANON_KEY` / `VITE_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `TURNSTILE_SITE_KEY` / `VITE_TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`
- `RESEND_API_KEY`
- `ENQUIRY_NOTIFY_EMAIL`
- `GA_MEASUREMENT_ID` / `VITE_GA_MEASUREMENT_ID`
- `GTM_CONTAINER_ID` / `VITE_GTM_CONTAINER_ID`
- `GOOGLE_SITE_VERIFICATION` / `VITE_GOOGLE_SITE_VERIFICATION`
