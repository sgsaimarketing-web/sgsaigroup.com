-- ============================================================================
-- SGS AI Group CMS — V1.4 Phase 4 Additive Enquiry Management Indexes Migration
-- Timestamped Filename: 20261219010000_enquiry_management_indexes.sql
--
-- Required Execution Order:
--   Execute ONLY after 20261130_contact_enquiries.sql and V1.3 RC1 migrations.
--
-- Scope (100% additive & non-destructive):
--   1. Add composite indexes on public.contact_enquiries to accelerate CMS
--      admin filtering by pipeline status, email notification health, and
--      service category alongside chronological sorting.
--   2. Preserve ALL existing columns, data rows, RLS policies, grants
--      (no client DELETE, select + update(status) for verified CMS admins,
--      service_role backend access), and deduplication constraints.
--
-- Safe non-destructive rollback (indexes only):
--   drop index if exists public.idx_contact_enquiries_status_created_at;
--   drop index if exists public.idx_contact_enquiries_notification_created_at;
--   drop index if exists public.idx_contact_enquiries_service_created_at;
-- ============================================================================

begin;

do $$
begin
  if to_regclass('public.contact_enquiries') is null then
    raise exception 'Prerequisite missing: public.contact_enquiries does not exist. Apply 20261130_contact_enquiries.sql first.';
  end if;
end
$$;

create index if not exists idx_contact_enquiries_status_created_at
  on public.contact_enquiries (status, created_at desc);

create index if not exists idx_contact_enquiries_notification_created_at
  on public.contact_enquiries (notification_status, created_at desc);

create index if not exists idx_contact_enquiries_service_created_at
  on public.contact_enquiries (service_category, created_at desc);

commit;
