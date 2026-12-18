-- ============================================================================
-- SGS AI Group CMS — V1.2 Phase 2 Additive Migration
--
-- Required Execution Order:
--   1. supabase/migrations/20261216_phase1_atomic_publish_and_50mb_bucket.sql
--   2. supabase/migrations/20261217_phase2_media_library_and_strict_publish.sql
--
-- Changes:
--   1. Persistent Media Library Catalog (public.cms_media_assets) with metadata
--      soft-trash (live CDN URL preservation), technical asset metadata, SHA-256
--      deduplication index, server-derived JWT audit attribution trigger, and
--      strict administrator-only RLS + privileges.
--   2. Strict non-null draft revision & hash optimistic concurrency in
--      public.publish_site_content_draft(jsonb, timestamptz, text) and
--      authoritative public.save_site_content_draft(jsonb) hash/revision RPC.
--
-- Non-destructive: Preserves all existing tables, live content, draft content,
-- version history, administrator accounts, and stored CDN media objects.
--
-- Pre-migration backup guidance:
--   Export/backup public.site_content, public.site_content_versions, and
--   public.cms_media_assets (via Supabase Dashboard Backups or pg_dump) before
--   applying schema changes in production.
--
-- Transactional notes:
--   Execute DDL/RPC statements cleanly within a transaction where supported.
--   Do NOT automatically reset or drop tables during rollout or rollback.
--
-- Safe non-destructive rollback sequence (never drops public.cms_media_assets):
--   1. Roll back the application deployment to the prior known-good release.
--   2. Restore Storage DELETE policy if reverting before Phase 2.1 app code:
--      drop policy if exists "Only CMS admins can delete media" on storage.objects;
--      create policy "Only CMS admins can delete media"
--        on storage.objects for delete to authenticated
--        using (bucket_id = 'cms-media' and public.is_cms_admin());
--   3. Optionally revert only RPCs while KEEPING public.cms_media_assets intact
--      (preserving all SHA-256 hashes, display names, dimensions, and Trash state):
--      revoke all on function public.verify_and_prepare_permanent_media_delete(text) from authenticated;
--      drop function if exists public.verify_and_prepare_permanent_media_delete(text);
--      -- Re-apply prior publish_site_content_draft signature if required.
--   4. Do NOT execute DROP TABLE public.cms_media_assets during standard rollback.
-- ============================================================================

-- 1. Persistent CMS Media Library Catalog
create table if not exists public.cms_media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_bucket text not null default 'cms-media',
  storage_path text not null unique,
  public_url text not null,
  file_name text not null,
  display_name text not null,
  media_kind text not null check (media_kind in ('image', 'video')),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  aspect_ratio text,
  duration_seconds numeric(10, 3) check (duration_seconds is null or duration_seconds >= 0),
  sha256_hash text,
  is_cover_asset boolean not null default false,
  uploaded_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  trashed_at timestamptz,
  trashed_by text
);

create index if not exists idx_cms_media_assets_kind_created_at
  on public.cms_media_assets (media_kind, created_at desc);

create index if not exists idx_cms_media_assets_trashed_created_at
  on public.cms_media_assets (trashed_at, created_at desc);

create index if not exists idx_cms_media_assets_sha256_active
  on public.cms_media_assets (sha256_hash)
  where sha256_hash is not null and trashed_at is null;

create index if not exists idx_cms_media_assets_cover_active
  on public.cms_media_assets (is_cover_asset, created_at desc)
  where is_cover_asset = true;

-- Server-derived JWT attribution trigger for uploaded_by / trashed_by / timestamps
create or replace function public.trg_cms_media_assets_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor text;
  v_now timestamptz := now();
begin
  v_actor := coalesce(
    nullif(trim(coalesce(auth.jwt() ->> 'email', '')), ''),
    nullif(trim(coalesce(auth.uid()::text, '')), ''),
    'authenticated-admin'
  );

  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, v_now);
    new.updated_at := v_now;
    new.uploaded_by := v_actor;
    if new.trashed_at is not null then
      new.trashed_by := v_actor;
    else
      new.trashed_by := null;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.uploaded_by := old.uploaded_by;
    new.updated_at := v_now;

    if new.trashed_at is null then
      new.trashed_by := null;
    elsif old.trashed_at is null and new.trashed_at is not null then
      new.trashed_by := v_actor;
    else
      new.trashed_by := coalesce(old.trashed_by, v_actor);
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists cms_media_assets_audit on public.cms_media_assets;
create trigger cms_media_assets_audit
  before insert or update on public.cms_media_assets
  for each row
  execute function public.trg_cms_media_assets_audit();

alter table public.cms_media_assets enable row level security;

revoke all on table public.cms_media_assets from public, anon;
grant select, insert, update, delete on table public.cms_media_assets to authenticated;

drop policy if exists "Only CMS admins can read media catalog" on public.cms_media_assets;
create policy "Only CMS admins can read media catalog"
  on public.cms_media_assets
  for select
  to authenticated
  using (public.is_cms_admin());

drop policy if exists "Only CMS admins can insert media catalog" on public.cms_media_assets;
create policy "Only CMS admins can insert media catalog"
  on public.cms_media_assets
  for insert
  to authenticated
  with check (public.is_cms_admin());

drop policy if exists "Only CMS admins can update media catalog" on public.cms_media_assets;
create policy "Only CMS admins can update media catalog"
  on public.cms_media_assets
  for update
  to authenticated
  using (public.is_cms_admin())
  with check (public.is_cms_admin());

drop policy if exists "Only CMS admins can delete media catalog" on public.cms_media_assets;
create policy "Only CMS admins can delete media catalog"
  on public.cms_media_assets
  for delete
  to authenticated
  using (public.is_cms_admin() and trashed_at is not null);

-- 1b. Authoritative Server-Side Media Reference Verification & Permanent Deletion Guard
-- Scans ALL site_content rows ('live', 'draft', etc.) and ALL site_content_versions
-- snapshots with zero fixed row limit. Fails closed if path is invalid/empty.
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

revoke all on function public.is_media_asset_referenced(text, text) from public, anon;
grant execute on function public.is_media_asset_referenced(text, text) to authenticated;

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
declare
  v_public_url text;
  v_trashed_at timestamptz;
begin
  if not public.is_cms_admin() then
    return false;
  end if;

  if p_bucket_id <> 'cms-media'
     or p_storage_path is null
     or p_storage_path !~ '^(images|videos|posters)/[a-zA-Z0-9._-]+$' then
    return false;
  end if;

  select a.public_url, a.trashed_at
  into v_public_url, v_trashed_at
  from public.cms_media_assets a
  where a.storage_bucket = p_bucket_id
    and a.storage_path = p_storage_path;

  if not found or v_trashed_at is null then
    return false;
  end if;

  if public.is_media_asset_referenced(p_storage_path, v_public_url) then
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.can_permanently_delete_cms_media(text, text) from public, anon;
grant execute on function public.can_permanently_delete_cms_media(text, text) to authenticated;

create or replace function public.verify_and_prepare_permanent_media_delete(
  p_storage_path text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_asset public.cms_media_assets%rowtype;
begin
  if not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  -- Serialize with live publication to prevent concurrent reference races
  perform pg_advisory_xact_lock(hashtext('cms_media_mutation_lock'));

  if p_storage_path is null or p_storage_path !~ '^(images|videos|posters)/[a-zA-Z0-9._-]+$' then
    raise exception 'Invalid media storage path for permanent deletion.' using errcode = '22023';
  end if;

  select *
  into v_asset
  from public.cms_media_assets
  where storage_bucket = 'cms-media'
    and storage_path = p_storage_path
  for update;

  if not found then
    raise exception 'Asset must be registered in Media Library and moved to Trash before permanent deletion.' using errcode = '22023';
  end if;

  if v_asset.trashed_at is null then
    raise exception 'Move this asset to Trash before permanently deleting it.' using errcode = '22023';
  end if;

  -- Lock live and draft content rows while checking complete reference graph
  perform 1 from public.site_content where id in ('live', 'draft') for share;

  if public.is_media_asset_referenced(v_asset.storage_path, v_asset.public_url) then
    raise exception 'Deletion blocked: this media asset is still referenced in live content, active draft, or protected version history.' using errcode = '40001';
  end if;

  return jsonb_build_object(
    'ok', true,
    'allowed', true,
    'storage_bucket', v_asset.storage_bucket,
    'storage_path', v_asset.storage_path,
    'trashed_at', v_asset.trashed_at
  );
end;
$$;

revoke all on function public.verify_and_prepare_permanent_media_delete(text) from public, anon;
grant execute on function public.verify_and_prepare_permanent_media_delete(text) to authenticated;

drop policy if exists "Only CMS admins can delete media" on storage.objects;
create policy "Only CMS admins can delete media"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'cms-media'
    and public.is_cms_admin()
    and public.can_permanently_delete_cms_media(bucket_id, name)
  );

-- 2. Authoritative private draft save RPC returning exact Postgres updated_at and md5 hash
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
  if not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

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

-- 3. Harden atomic publishing RPC with strict non-null draft existence, revision, hash & content equality check
drop function if exists public.publish_site_content_draft(jsonb, timestamptz);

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
  -- 1. Enforce database-level administrator authorization
  if not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  -- Serialize live publication against permanent media deletion
  perform pg_advisory_xact_lock(hashtext('cms_media_mutation_lock'));

  -- 2. Derive audit identity strictly from verified Supabase JWT authentication context
  v_actor := coalesce(
    nullif(trim(coalesce(auth.jwt() ->> 'email', '')), ''),
    nullif(trim(coalesce(auth.uid()::text, '')), ''),
    'authenticated-admin'
  );

  -- 3. Null-safe SiteData structure & permanent media URL validation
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

  -- 4. Lock the authoritative draft row and require draft existence + non-null revision + hash + content equality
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

  -- 5. Lock live row & archive prior live snapshot in version history before replacing it
  select data into v_live_data
  from public.site_content
  where id = 'live'
  for update;

  if v_live_data is not null then
    insert into public.site_content_versions (content_id, data, created_by)
    values ('live', v_live_data, v_actor);
  end if;

  -- 6. Upsert the validated live snapshot
  insert into public.site_content (id, data, updated_at, updated_by)
  values ('live', next_data, v_now, v_actor)
  on conflict (id) do update
  set
    data = excluded.data,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by;

  -- 7. Consume only the locked & verified draft row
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
