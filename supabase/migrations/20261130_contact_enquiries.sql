-- ============================================================================
-- SGS AI Group — Private Contact Enquiries Table & Strict RLS Migration
-- IMPORTANT: Review carefully and execute manually in Supabase Dashboard -> SQL Editor.
-- Does NOT modify cms_admins, site_content, site_content_versions, or cms-media.
-- Requires public.is_cms_admin() from supabase/schema.sql.
-- ============================================================================

do $$
begin
  if to_regprocedure('public.is_cms_admin()') is null then
    raise exception 'Prerequisite missing: public.is_cms_admin() was not found. Execute supabase/schema.sql first before running this migration.';
  end if;
end
$$;

create table if not exists public.contact_enquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(trim(name)) between 1 and 160),
  email text not null check (char_length(trim(email)) between 3 and 254),
  phone_or_whatsapp text check (phone_or_whatsapp is null or char_length(phone_or_whatsapp) <= 40),
  engagement_pathway text check (engagement_pathway is null or char_length(engagement_pathway) <= 60),
  service_category text not null check (char_length(trim(service_category)) between 1 and 120),
  message text not null check (char_length(trim(message)) between 10 and 4000),
  source_page text check (source_page is null or char_length(source_page) <= 300),
  utm_source text check (utm_source is null or char_length(utm_source) <= 120),
  utm_medium text check (utm_medium is null or char_length(utm_medium) <= 120),
  utm_campaign text check (utm_campaign is null or char_length(utm_campaign) <= 120),
  utm_term text check (utm_term is null or char_length(utm_term) <= 120),
  utm_content text check (utm_content is null or char_length(utm_content) <= 120),
  submission_hash text not null check (char_length(submission_hash) = 64),
  submission_window bigint not null default (floor(extract(epoch from now()) / 600))::bigint,
  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'archived')),
  notification_status text not null default 'pending' check (notification_status in ('pending', 'sent', 'failed', 'skipped')),
  notification_attempts integer not null default 0 check (notification_attempts >= 0),
  notification_last_attempt_at timestamptz,
  notification_sent_at timestamptz,
  notification_error text check (notification_error is null or char_length(notification_error) <= 500),
  notification_message_id text check (notification_message_id is null or char_length(notification_message_id) <= 120)
);

-- Idempotent additive columns in case an earlier draft table already exists
alter table public.contact_enquiries
  add column if not exists submission_window bigint not null default (floor(extract(epoch from now()) / 600))::bigint,
  add column if not exists notification_status text not null default 'pending',
  add column if not exists notification_attempts integer not null default 0,
  add column if not exists notification_last_attempt_at timestamptz,
  add column if not exists notification_sent_at timestamptz,
  add column if not exists notification_error text,
  add column if not exists notification_message_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'contact_enquiries_notification_status_check'
      and conrelid = 'public.contact_enquiries'::regclass
  ) then
    alter table public.contact_enquiries
      add constraint contact_enquiries_notification_status_check
      check (notification_status in ('pending', 'sent', 'failed', 'skipped'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'contact_enquiries_notification_attempts_check'
      and conrelid = 'public.contact_enquiries'::regclass
  ) then
    alter table public.contact_enquiries
      add constraint contact_enquiries_notification_attempts_check
      check (notification_attempts >= 0);
  end if;
end
$$;

-- Indexes for admin review order and atomic 10-minute duplicate submission prevention
create index if not exists idx_contact_enquiries_created_at
  on public.contact_enquiries (created_at desc);

create unique index if not exists idx_contact_enquiries_dedupe_window
  on public.contact_enquiries (submission_hash, submission_window);

-- Strictly enable Row-Level Security
alter table public.contact_enquiries enable row level security;

-- Zero public (anon / public) access: browser clients cannot read, insert, update, or delete.
-- All inserts are performed server-side via Cloudflare Worker / Express using SUPABASE_SERVICE_ROLE_KEY.
revoke all on table public.contact_enquiries from anon, public;
revoke insert, delete on table public.contact_enquiries from authenticated;

-- Only authenticated CMS administrators can read enquiries or update workflow / notification recovery fields
drop policy if exists "Only CMS admins can read enquiries" on public.contact_enquiries;
create policy "Only CMS admins can read enquiries"
  on public.contact_enquiries
  for select
  to authenticated
  using (public.is_cms_admin());

drop policy if exists "Only CMS admins can update enquiry status" on public.contact_enquiries;
create policy "Only CMS admins can update enquiry status"
  on public.contact_enquiries
  for update
  to authenticated
  using (public.is_cms_admin())
  with check (public.is_cms_admin());

grant select, update on table public.contact_enquiries to authenticated;

-- Retention recommendation (Malaysia PDPA): periodically review and purge archived
-- enquiries older than 24 months once commercial correspondence concludes.

-- ============================================================================
-- ROLLBACK PROCEDURE (Manual Only — Drops ONLY contact_enquiries artifacts)
-- ============================================================================
-- drop policy if exists "Only CMS admins can update enquiry status" on public.contact_enquiries;
-- drop policy if exists "Only CMS admins can read enquiries" on public.contact_enquiries;
-- drop index if exists public.idx_contact_enquiries_dedupe_window;
-- drop index if exists public.idx_contact_enquiries_created_at;
-- drop table if exists public.contact_enquiries;
