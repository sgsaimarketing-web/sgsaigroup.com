-- ============================================================================
-- SGS AI Group CMS — Supabase Postgres + Storage + Row-Level Security Schema
-- Run this entire script once in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1a. Role-based Administrator Profiles table (linked to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_profile_role
    check (role in ('user', 'admin'))
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- 1b. Authorized CMS Administrators email allowlist (legacy / secondary support)
create table if not exists public.cms_admins (
  email text primary key,
  created_at timestamptz not null default now()
);

-- Seed primary studio administrator (update or add more admin emails as needed)
insert into public.cms_admins (email)
values ('sgsaimarketing@gmail.com')
on conflict (email) do nothing;

alter table public.cms_admins enable row level security;

drop policy if exists "Admins can read own allowlist row" on public.cms_admins;
create policy "Admins can read own allowlist row"
  on public.cms_admins
  for select
  to authenticated
  using (lower(auth.jwt() ->> 'email') = lower(email));

-- Helper function for RLS admin check (supports both public.profiles and public.cms_admins)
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

-- 2. Live Website Content JSONB Table
create table if not exists public.site_content (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.site_content enable row level security;

drop policy if exists "Public can read published site content" on public.site_content;
create policy "Public can read published site content"
  on public.site_content
  for select
  to anon, authenticated
  using (id = 'live' or public.is_cms_admin());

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

-- 3. Immutable Version History Snapshots (Rollback & Audit Trail)
create table if not exists public.site_content_versions (
  id bigint generated always as identity primary key,
  content_id text not null default 'live',
  data jsonb not null,
  created_at timestamptz not null default now(),
  created_by text
);

alter table public.site_content_versions enable row level security;

drop policy if exists "Only CMS admins can read version history" on public.site_content_versions;
create policy "Only CMS admins can read version history"
  on public.site_content_versions
  for select
  to authenticated
  using (public.is_cms_admin());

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

-- Trigger guards enforcing RPC-only mutations on site_content & immutable site_content_versions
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

-- Explicit least-privilege PostgreSQL grants (mutations handled strictly via RPCs)
grant usage on schema public to anon, authenticated;

revoke insert, update, delete, truncate on table public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;

revoke insert, update, delete, truncate on table public.cms_admins from public, anon, authenticated;
grant select on public.cms_admins to authenticated;

revoke all on function public.is_cms_admin() from public;
grant execute on function public.is_cms_admin() to anon, authenticated;

revoke insert, update, delete, truncate on table public.site_content from public, anon, authenticated;
grant select on public.site_content to anon, authenticated;

revoke insert, update, delete, truncate on table public.site_content_versions from public, anon, authenticated;
grant select on public.site_content_versions to authenticated;
revoke usage, select, update on all sequences in schema public from public, anon, authenticated;

drop function if exists public.publish_site_content_draft(jsonb, text);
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

drop function if exists public.save_site_content_draft(jsonb);

create or replace function public.get_site_content_draft_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.site_content%rowtype;
begin
  if auth.uid() is null or not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  select *
  into v_row
  from public.site_content
  where id = 'draft';

  if not found or v_row.data is null then
    return jsonb_build_object(
      'has_draft', false,
      'updated_at', null,
      'draft_hash', null,
      'updated_by', null,
      'data', null
    );
  end if;

  return jsonb_build_object(
    'has_draft', true,
    'updated_at', v_row.updated_at,
    'draft_hash', md5(v_row.data::text),
    'updated_by', v_row.updated_by,
    'data', v_row.data
  );
end;
$$;

revoke all on function public.get_site_content_draft_state() from public, anon;
grant execute on function public.get_site_content_draft_state() to authenticated;

create or replace function public.save_site_content_draft(
  next_data jsonb,
  expected_draft_updated_at timestamptz default null,
  expected_draft_hash text default null,
  force_overwrite boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor text;
  v_now timestamptz := now();
  v_existing_data jsonb;
  v_existing_updated_at timestamptz;
  v_existing_hash text;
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

  select data, updated_at
  into v_existing_data, v_existing_updated_at
  from public.site_content
  where id = 'draft'
  for update;

  if v_existing_updated_at is null and not coalesce(force_overwrite, false)
     and (expected_draft_updated_at is not null or nullif(trim(expected_draft_hash), '') is not null) then
    raise exception 'Draft conflict: remote draft has already been published or discarded. Reload before saving.' using errcode = '40001';
  end if;

  if v_existing_updated_at is not null and not coalesce(force_overwrite, false) then
    v_existing_hash := md5(v_existing_data::text);

    if expected_draft_updated_at is null then
      raise exception 'Draft conflict: another administrator session has an active remote draft (%). Reload latest remote draft or confirm overwrite.', v_existing_updated_at using errcode = '40001';
    end if;

    if abs(extract(epoch from (v_existing_updated_at - expected_draft_updated_at))) > 0.001 then
      raise exception 'Draft conflict: a newer remote draft revision (%) was saved by another session. Reload latest remote draft or confirm overwrite.', v_existing_updated_at using errcode = '40001';
    end if;

    if expected_draft_hash is null or length(trim(expected_draft_hash)) = 0 then
      raise exception 'Draft conflict: authoritative draft hash is required. Reload latest remote draft.' using errcode = '40001';
    end if;

    if v_existing_hash <> trim(expected_draft_hash) then
      raise exception 'Draft conflict: remote draft content hash changed since last load. Reload latest remote draft or confirm overwrite.' using errcode = '40001';
    end if;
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

revoke all on function public.save_site_content_draft(jsonb, timestamptz, text, boolean) from public, anon;
grant execute on function public.save_site_content_draft(jsonb, timestamptz, text, boolean) to authenticated;

drop function if exists public.discard_site_content_draft();

create or replace function public.discard_site_content_draft(
  expected_draft_updated_at timestamptz default null,
  expected_draft_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_updated_at timestamptz;
  v_existing_data jsonb;
  v_existing_hash text;
  v_discarded boolean := false;
begin
  if auth.uid() is null or not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('cms_media_mutation_lock'));
  perform set_config('app.cms_write_context', 'draft_rpc', true);

  select data, updated_at
  into v_existing_data, v_existing_updated_at
  from public.site_content
  where id = 'draft'
  for update;

  if found and v_existing_updated_at is not null then
    v_existing_hash := md5(v_existing_data::text);

    if expected_draft_updated_at is null then
      raise exception 'Draft conflict: another administrator session has an active remote draft (%). Reload latest remote draft before discarding.', v_existing_updated_at using errcode = '40001';
    end if;

    if abs(extract(epoch from (v_existing_updated_at - expected_draft_updated_at))) > 0.001 then
      raise exception 'Draft conflict: a newer remote draft revision (%) was saved by another session. Reload latest remote draft before discarding.', v_existing_updated_at using errcode = '40001';
    end if;

    if expected_draft_hash is null or length(trim(expected_draft_hash)) = 0 then
      raise exception 'Draft conflict: authoritative draft hash is required. Reload latest remote draft.' using errcode = '40001';
    end if;

    if v_existing_hash <> trim(expected_draft_hash) then
      raise exception 'Draft conflict: remote draft content hash changed since last load. Reload latest remote draft before discarding.' using errcode = '40001';
    end if;
  end if;

  delete from public.site_content
  where id = 'draft';
  v_discarded := found;

  return jsonb_build_object(
    'ok', true,
    'discarded', v_discarded
  );
end;
$$;

revoke all on function public.discard_site_content_draft(timestamptz, text) from public, anon;
grant execute on function public.discard_site_content_draft(timestamptz, text) to authenticated;

-- 3b. Persistent Media Library Catalog (Phase 2)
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

revoke all on function public.trg_cms_media_assets_audit() from public, anon, authenticated;

alter table public.cms_media_assets enable row level security;

revoke all on table public.cms_media_assets from public, anon, authenticated;
grant select, insert, update on table public.cms_media_assets to authenticated;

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
drop policy if exists "Production blocks permanent media catalog deletion" on public.cms_media_assets;
create policy "Production blocks permanent media catalog deletion"
  on public.cms_media_assets
  for delete
  to anon, authenticated
  using (false);

-- Server-side Media Reference Verification & Production Permanent Deletion Prevention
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

revoke all on function public.is_media_asset_referenced(text, text) from public, anon, authenticated;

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

-- 4. Enable Realtime Cross-Device Updates on site_content
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'site_content'
  ) then
    alter publication supabase_realtime add table public.site_content;
  end if;
end
$$;

-- 5. Public CDN Storage Bucket for Images & Videos (50MB max per file)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cms-media',
  'cms-media',
  true,
  52428800,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'video/mp4',
    'video/x-m4v',
    'video/m4v',
    'video/webm',
    'video/quicktime',
    'video/ogg',
    'application/ogg',
    'video/x-matroska',
    'video/matroska',
    'video/x-msvideo',
    'video/avi',
    'video/msvideo',
    'video/3gpp',
    'video/mpeg',
    'video/x-mpeg',
    'application/octet-stream'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage Object RLS Policies
drop policy if exists "Public can view CMS media" on storage.objects;
create policy "Public can view CMS media"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'cms-media');

drop policy if exists "Only CMS admins can upload media" on storage.objects;
create policy "Only CMS admins can upload media"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'cms-media' and public.is_cms_admin());

drop policy if exists "Only CMS admins can update media" on storage.objects;
create policy "Only CMS admins can update media"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'cms-media' and public.is_cms_admin())
  with check (bucket_id = 'cms-media' and public.is_cms_admin());

drop policy if exists "Only CMS admins can delete media" on storage.objects;
drop policy if exists "Production blocks permanent media deletion" on storage.objects;
create policy "Production blocks permanent media deletion"
  on storage.objects
  for delete
  to anon, authenticated
  using (bucket_id = 'cms-media' and false);
