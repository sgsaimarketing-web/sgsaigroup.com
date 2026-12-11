# SGS AI Group Website

Production website and private content-management interface for SGS AI Group / SGS AI Marketing.

## Architecture

- React, TypeScript, Vite and Tailwind CSS
- Cloudflare Worker for prerendering, public configuration and enquiry handling
- Supabase Auth, Postgres and Storage for the private CMS
- Cloudflare Turnstile for enquiry abuse protection
- Google Tag Manager / GA4 for consent-aware analytics

The public website is available at `/`. The private CMS is isolated under `/admin` and requires an authenticated Supabase user who passes the database `is_cms_admin()` check.

## Local verification

```bash
npm ci
npm run check
```

`npm run check` performs TypeScript validation, automated tests, a production build and a production dependency audit.

## Production configuration

Use `.env.example` as the variable reference. Never commit service-role keys, Turnstile secrets, Resend keys, passwords or session secrets.

Configure the following in the Cloudflare environment:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` as a secret
- `TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY` as a secret
- `RESEND_API_KEY` as a secret
- `ENQUIRY_NOTIFY_EMAIL`
- `GTM_CONTAINER_ID` or `GA_MEASUREMENT_ID`

Public Supabase credentials identify the project; Row Level Security remains the authorization boundary.

## Release checklist

1. Run `npm run check`.
2. Verify `/`, `/privacy`, `/admin` and `/sitemap.xml` in the preview deployment.
3. Confirm the public page contains no CMS launcher.
4. Test one enquiry and confirm persistence plus notification delivery.
5. Verify Turnstile and GTM/GA4 in production.
6. Confirm `/admin` returns private/no-store and noindex headers.
7. Publish the production deployment and inspect browser console errors.

## Media rules

- Use WebP or AVIF for public images where practical.
- Keep portfolio preview images below 250 KB when possible.
- Use compressed MP4/WebM video with a poster and `preload="none"`.
- Never upload confidential client source files to the public portfolio bucket.
