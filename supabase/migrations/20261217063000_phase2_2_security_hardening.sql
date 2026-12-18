-- ============================================================================
-- SGS AI Group CMS — V1.2 Phase 2.2 Additive Security Hardening Migration
-- Timestamped Filename: 20261217063000_phase2_2_security_hardening.sql
--
-- Required Execution Order:
--   1. supabase/migrations/20261216_phase1_atomic_publish_and_50mb_bucket.sql
--   2. supabase/migrations/20261217_phase2_media_library_and_strict_publish.sql
--   3. supabase/migrations/20261217063000_phase2_2_security_hardening.sql
--   4. supabase/migrations/20261217070000_phase3_draft_concurrency_and_hardening.sql
--
-- Security Hardening Scope:
--   1. Database-enforced atomic publishing authorization:
--      - Require authenticated auth.uid() + verified admin status inside
--        public.is_cms_admin(), save_site_content_draft, discard_site_content_draft,
--        and publish_site_content_draft.
--      - Revoke ALL direct INSERT / UPDATE / DELETE privileges on public.site_content
--        and public.site_content_versions from public, anon, and authenticated.
--      - Replace permissive direct-write RLS policies with fail-closed deny policies
--        and BEFORE-mutation triggers enforcing RPC-only context tokens.
--   2. Production-level prevention of permanent media deletion:
--      - Block DELETE on public.cms_media_assets and storage.objects (bucket cms-media)
--        at both privilege and RLS levels while preserving soft-trash & restore.
--      - Fail-closed production guard in verify_and_prepare_permanent_media_delete
--        and can_permanently_delete_cms_media.
--   3. Administrator-only access & least-privilege execution on database functions:
--      - Enforce auth.uid() is not null and public.is_cms_admin() inside
--        public.is_media_asset_referenced to close private draft/version oracle probes.
--      - Revoke direct client EXECUTE on internal/trigger/destructive helper functions
--        and revoke direct writes on public.profiles and public.cms_admins.
--
-- Non-destructive: Preserves all live content, active draft content, version history,
-- administrator accounts, media catalog metadata, and stored CDN media objects.
--
-- Pre-migration backup guidance:
--   Take a Supabase backup / pg_dump snapshot of public.site_content,
--   public.site_content_versions, and public.cms_media_assets before executing.
--
-- Safe non-destructive rollback sequence (never drops tables or deletes data):
--   1. Roll back the application bundle to the prior release if needed.
--   2. Do NOT execute DROP TABLE on public.cms_media_assets, public.site_content,
--      or public.site_content_versions during rollback.
--   3. Only if reverting to a prior release that requires direct draft DELETE,
--      re-enable discard_site_content_draft or restore only the affected policy.
-- ============================================================================

begin;

-- 1. Harden public.is_cms_admin() to require a valid authenticated auth.uid()
create or replace function public.is_cms_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
    auth.uid() is not null
    and (
      exists (
        select 1
        from public.profiles
        where id = auth.uid()
          and role = 'admin'
      )
      or exists (
        select 1
        from public.cms_admins
        where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
    )
  );
$$;

revoke all on function public.is_cms_admin() from public;
-- Retained for anon + authenticated strictly because public.site_content SELECT RLS
-- evaluates (id = 'live' or public.is_cms_admin()); returns false when auth.uid() is null.
grant execute on function public.is_cms_admin() to anon, authenticated;

-- Prevent any client-side tampering with administrator role or allowlist tables
revoke insert, update, delete, truncate on table public.profiles from public, anon, authenticated;
revoke insert, update, delete, truncate on table public.cms_admins from public, anon, authenticated;

-- 2. Database-Enforced Atomic Publishing & Draft-Only RPC Authorization
drop function if exists public.publish_site_content_draft(jsonb, text);
drop function if exists public.publish_site_content_draft(jsonb, timestamptz);

create or replace function public.trg_enforce_atomic_site_content_mutations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ctx text := coalesce(current_setting('app.cms_write_context', true), '');
  v_row_id text := coalesce(new.id, old.id, '');
begin
  if v_row_id = 'live' then
    if v_ctx <> 'atomic_publish_rpc' then
      raise exception 'Live site content can only be updated atomically via publish_site_content_draft().' using errcode = '42501';
    end if;
    return coalesce(new, old);
  end if;

  if v_row_id = 'draft' then
    if v_ctx not in ('draft_rpc', 'atomic_publish_rpc') then
      raise exception 'Draft content can only be modified via save_site_content_draft(), discard_site_content_draft(), or publish_site_content_draft().' using errcode = '42501';
    end if;
    return coalesce(new, old);
  end if;

  raise exception 'Unsupported site_content row id mutation (%).', v_row_id using errcode = '42501';
end;
$$;

revoke all on function public.trg_enforce_atomic_site_content_mutations() from public, anon, authenticated;

drop trigger if exists enforce_atomic_site_content_mutations on public.site_content;
create trigger enforce_atomic_site_content_mutations
  before insert or update or delete on public.site_content
  for each row
  execute function public.trg_enforce_atomic_site_content_mutations();

create or replace function public.trg_enforce_atomic_site_content_versions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ctx text := coalesce(current_setting('app.cms_write_context', true), '');
begin
  if tg_op in ('UPDATE', 'DELETE') then
    raise exception 'Version history snapshots are immutable and cannot be modified or deleted.' using errcode = '42501';
  end if;

  if v_ctx <> 'atomic_publish_rpc' then
    raise exception 'Version history snapshots can only be created atomically inside publish_site_content_draft().' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.trg_enforce_atomic_site_content_versions() from public, anon, authenticated;

drop trigger if exists enforce_atomic_site_content_versions on public.site_content_versions;
create trigger enforce_atomic_site_content_versions
  before insert or update or delete on public.site_content_versions
  for each row
  execute function public.trg_enforce_atomic_site_content_versions();

-- Revoke ALL direct client writes on site_content & site_content_versions (read-only via RLS; writes RPC-only)
revoke insert, update, delete, truncate on table public.site_content from public, anon, authenticated;
revoke insert, update, delete, truncate on table public.site_content_versions from public, anon, authenticated;
revoke usage, select, update on all sequences in schema public from public, anon, authenticated;

drop policy if exists "Only CMS admins can insert site content" on public.site_content;
drop policy if exists "No direct inserts on site content" on public.site_content;
create policy "No direct inserts on site content"
  on public.site_content
  for insert
  to anon, authenticated
  with check (false);

drop policy if exists "Only CMS admins can update site content" on public.site_content;
drop policy if exists "No direct updates on site content" on public.site_content;
create policy "No direct updates on site content"
  on public.site_content
  for update
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "Only CMS admins can delete site content" on public.site_content;
drop policy if exists "No direct deletes on site content" on public.site_content;
create policy "No direct deletes on site content"
  on public.site_content
  for delete
  to anon, authenticated
  using (false);

drop policy if exists "Only CMS admins can insert version history" on public.site_content_versions;
drop policy if exists "No direct inserts on version history" on public.site_content_versions;
create policy "No direct inserts on version history"
  on public.site_content_versions
  for insert
  to anon, authenticated
  with check (false);

drop policy if exists "No direct updates on version history" on public.site_content_versions;
create policy "No direct updates on version history"
  on public.site_content_versions
  for update
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists "No direct deletes on version history" on public.site_content_versions;
create policy "No direct deletes on version history"
  on public.site_content_versions
  for delete
  to anon, authenticated
  using (false);

-- Harden save_site_content_draft with explicit auth.uid() + admin check & context token
create or replace function public.save_site_content_draft(
  next_data jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor text;
  v_now timestamptz := now();
  v_saved_data jsonb;
  v_saved_at timestamptz;
begin
  if auth.uid() is null or not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('cms_media_mutation_lock'));
  perform set_config('app.cms_write_context', 'draft_rpc', true);

  v_actor := coalesce(
    nullif(trim(coalesce(auth.jwt() ->> 'email', '')), ''),
    nullif(trim(coalesce(auth.uid()::text, '')), ''),
    'authenticated-admin'
  );

  if next_data is null
     or coalesce(jsonb_typeof(next_data), '') <> 'object'
     or coalesce(jsonb_typeof(next_data -> 'hero'), '') <> 'object'
     or coalesce(jsonb_typeof(next_data -> 'caseStudies'), '') <> 'array' then
    raise exception 'Invalid SiteData draft snapshot.' using errcode = '22023';
  end if;

  insert into public.site_content (id, data, updated_at, updated_by)
  values ('draft', next_data, v_now, v_actor)
  on conflict (id) do update
  set
    data = excluded.data,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by
  returning data, updated_at into v_saved_data, v_saved_at;

  return jsonb_build_object(
    'ok', true,
    'updated_at', v_saved_at,
    'draft_hash', md5(v_saved_data::text)
  );
end;
$$;

revoke all on function public.save_site_content_draft(jsonb) from public, anon;
grant execute on function public.save_site_content_draft(jsonb) to authenticated;

-- Dedicated RPC for discarding the private draft cleanly when direct table DELETE is revoked
create or replace function public.discard_site_content_draft()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_discarded boolean := false;
begin
  if auth.uid() is null or not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('cms_media_mutation_lock'));
  perform set_config('app.cms_write_context', 'draft_rpc', true);

  delete from public.site_content
  where id = 'draft';
  v_discarded := found;

  return jsonb_build_object(
    'ok', true,
    'discarded', v_discarded
  );
end;
$$;

revoke all on function public.discard_site_content_draft() from public, anon;
grant execute on function public.discard_site_content_draft() to authenticated;

-- Harden publish_site_content_draft with explicit auth.uid() + admin check & context token
create or replace function public.publish_site_content_draft(
  next_data jsonb,
  expected_draft_updated_at timestamptz default null,
  expected_draft_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_live_data jsonb;
  v_draft_data jsonb;
  v_draft_updated_at timestamptz;
  v_draft_hash text;
  v_actor text;
  v_now timestamptz := now();
  v_draft_consumed boolean := false;
begin
  if auth.uid() is null or not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('cms_media_mutation_lock'));
  perform set_config('app.cms_write_context', 'atomic_publish_rpc', true);

  v_actor := coalesce(
    nullif(trim(coalesce(auth.jwt() ->> 'email', '')), ''),
    nullif(trim(coalesce(auth.uid()::text, '')), ''),
    'authenticated-admin'
  );

  if next_data is null
     or coalesce(jsonb_typeof(next_data), '') <> 'object'
     or coalesce(jsonb_typeof(next_data -> 'config'), '') <> 'object'
     or coalesce(jsonb_typeof(next_data -> 'hero'), '') <> 'object'
     or coalesce(jsonb_typeof(next_data -> 'whoWeAre'), '') <> 'object'
     or coalesce(jsonb_typeof(next_data -> 'industries'), '') <> 'object'
     or coalesce(jsonb_typeof(next_data -> 'expertise'), '') <> 'object'
     or coalesce(jsonb_typeof(next_data -> 'contact'), '') <> 'object'
     or coalesce(jsonb_typeof(next_data -> 'workCategories'), '') <> 'array'
     or coalesce(jsonb_typeof(next_data -> 'caseStudies'), '') <> 'array' then
    raise exception 'Invalid SiteData snapshot: all core sections, categories, and caseStudies are required.' using errcode = '22023';
  end if;

  if next_data::text ~* '"(blob:|filesystem:|data:video/)' then
    raise exception 'Invalid SiteData snapshot: temporary preview media URLs (blob/filesystem/video data URL) must finish uploading before publishing live.' using errcode = '22023';
  end if;

  select data, updated_at
  into v_draft_data, v_draft_updated_at
  from public.site_content
  where id = 'draft'
  for update;

  if v_draft_updated_at is null or v_draft_data is null then
    raise exception 'Authoritative draft missing: save changes to the private draft before publishing live.' using errcode = '22023';
  end if;

  if expected_draft_updated_at is null then
    raise exception 'Draft conflict: expected draft revision timestamp is required before publishing.' using errcode = '22023';
  end if;

  if expected_draft_hash is null or length(trim(expected_draft_hash)) = 0 then
    raise exception 'Draft conflict: expected draft content hash is required before publishing.' using errcode = '22023';
  end if;

  v_draft_hash := md5(v_draft_data::text);

  if abs(extract(epoch from (v_draft_updated_at - expected_draft_updated_at))) > 0.001 then
    raise exception 'Draft conflict: a newer draft revision (%) exists. Review or save again before publishing.', v_draft_updated_at using errcode = '40001';
  end if;

  if v_draft_hash <> trim(expected_draft_hash) then
    raise exception 'Draft conflict: remote draft hash changed since last load. Save draft or reload before publishing.' using errcode = '40001';
  end if;

  if v_draft_data is distinct from next_data then
    raise exception 'Draft conflict: submitted snapshot differs from locked draft contents. Save draft before publishing.' using errcode = '40001';
  end if;

  select data into v_live_data
  from public.site_content
  where id = 'live'
  for update;

  if v_live_data is not null then
    insert into public.site_content_versions (content_id, data, created_by)
    values ('live', v_live_data, v_actor);
  end if;

  insert into public.site_content (id, data, updated_at, updated_by)
  values ('live', next_data, v_now, v_actor)
  on conflict (id) do update
  set
    data = excluded.data,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by;

  delete from public.site_content
  where id = 'draft'
    and updated_at = v_draft_updated_at;
  v_draft_consumed := found;

  if not v_draft_consumed then
    raise exception 'Draft conflict: locked draft revision could not be consumed atomically.' using errcode = '40001';
  end if;

  return jsonb_build_object(
    'ok', true,
    'updated_at', v_now,
    'live_revision', md5(next_data::text),
    'version_archived', v_live_data is not null,
    'draft_consumed', v_draft_consumed,
    'draft_hash', v_draft_hash
  );
end;
$$;

revoke all on function public.publish_site_content_draft(jsonb, timestamptz, text) from public, anon;
grant execute on function public.publish_site_content_draft(jsonb, timestamptz, text) to authenticated;

-- 3. Administrator-Only Access to Media Functions & Production Prevention of Permanent Deletion
create or replace function public.is_media_asset_referenced(
  p_storage_path text,
  p_public_url text default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_norm_path text;
  v_encoded_path text;
  v_clean_url text;
  v_path_pattern text;
  v_encoded_pattern text;
  v_url_pattern text;
begin
  -- Enforce administrator authorization inside SECURITY DEFINER function
  if auth.uid() is null or not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  v_norm_path := regexp_replace(trim(coalesce(p_storage_path, '')), '^/+', '');
  if v_norm_path = '' then
    return true;
  end if;

  v_encoded_path := replace(v_norm_path, ' ', '%20');
  v_clean_url := nullif(split_part(split_part(trim(coalesce(p_public_url, '')), '#', 1), '?', 1), '');

  v_path_pattern := '(^|[/":])' || regexp_replace(v_norm_path, '([.*+?^${}()|[\]\\])', '\\\1', 'g') || '([?#"]|$)';
  v_encoded_pattern := '(^|[/":])' || regexp_replace(v_encoded_path, '([.*+?^${}()|[\]\\])', '\\\1', 'g') || '([?#"]|$)';
  if v_clean_url is not null then
    v_url_pattern := '"' || regexp_replace(v_clean_url, '([.*+?^${}()|[\]\\])', '\\\1', 'g') || '([?#"]|$)';
  end if;

  if exists (
    select 1
    from public.site_content sc
    where sc.data::text ~ v_path_pattern
       or (v_encoded_path <> v_norm_path and sc.data::text ~ v_encoded_pattern)
       or (v_url_pattern is not null and sc.data::text ~ v_url_pattern)
  ) then
    return true;
  end if;

  if exists (
    select 1
    from public.site_content_versions v
    where v.data::text ~ v_path_pattern
       or (v_encoded_path <> v_norm_path and v.data::text ~ v_encoded_pattern)
       or (v_url_pattern is not null and v.data::text ~ v_url_pattern)
  ) then
    return true;
  end if;

  return false;
end;
$$;

-- Internal helper only — never directly callable by public, anon, or client authenticated roles
revoke all on function public.is_media_asset_referenced(text, text) from public, anon, authenticated;

-- Production fails closed on permanent media deletion while soft-trash/restore remain intact
create or replace function public.can_permanently_delete_cms_media(
  p_bucket_id text,
  p_storage_path text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return false;
end;
$$;

revoke all on function public.can_permanently_delete_cms_media(text, text) from public, anon, authenticated;

create or replace function public.verify_and_prepare_permanent_media_delete(
  p_storage_path text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  raise exception 'Permanent media deletion is disabled in production. Use recoverable Soft-Trash and Restore instead.' using errcode = '42501';
end;
$$;

revoke all on function public.verify_and_prepare_permanent_media_delete(text) from public, anon, authenticated;
revoke all on function public.trg_cms_media_assets_audit() from public, anon, authenticated;

-- Revoke DELETE on cms_media_assets & deny DELETE on both catalog and Storage objects in production
revoke delete, truncate on table public.cms_media_assets from public, anon, authenticated;
grant select, insert, update on table public.cms_media_assets to authenticated;

drop policy if exists "Only CMS admins can delete media catalog" on public.cms_media_assets;
drop policy if exists "Production blocks permanent media catalog deletion" on public.cms_media_assets;
create policy "Production blocks permanent media catalog deletion"
  on public.cms_media_assets
  for delete
  to anon, authenticated
  using (false);

drop policy if exists "Only CMS admins can delete media" on storage.objects;
drop policy if exists "Production blocks permanent media deletion" on storage.objects;
create policy "Production blocks permanent media deletion"
  on storage.objects
  for delete
  to anon, authenticated
  using (bucket_id = 'cms-media' and false);

commit;
