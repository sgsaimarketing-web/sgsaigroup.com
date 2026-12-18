-- ============================================================================
-- SGS AI Group CMS — V1.3 Phase 3 Additive Draft Concurrency & Hardening Migration
-- Timestamped Filename: 20261217070000_phase3_draft_concurrency_and_hardening.sql
--
-- Required Execution Order:
--   1. supabase/migrations/20261216_phase1_atomic_publish_and_50mb_bucket.sql
--   2. supabase/migrations/20261217_phase2_media_library_and_strict_publish.sql
--   3. supabase/migrations/20261217063000_phase2_2_security_hardening.sql
--   4. supabase/migrations/20261217070000_phase3_draft_concurrency_and_hardening.sql
--
-- Scope:
--   1. Database-enforced optimistic concurrency control (OCC) for draft autosaves:
--      - Replace save_site_content_draft(jsonb) with
--        save_site_content_draft(next_data jsonb, expected_draft_updated_at timestamptz, expected_draft_hash text, force_overwrite boolean).
--      - Reject stale or concurrent draft overwrites with SQLSTATE '40001' while allowing
--        explicit administrator conflict resolution (force_overwrite = true).
--   2. Authoritative draft inspection RPC (get_site_content_draft_state):
--      - Returns has_draft, updated_at, draft_hash, updated_by, and data exclusively
--        to verified authenticated administrators.
--
-- Non-destructive: Preserves all live content, active draft content, version history,
-- administrator accounts, media catalog metadata, and stored CDN media objects.
--
-- Safe non-destructive rollback sequence:
--   - Do NOT drop public.site_content or public.site_content_versions.
--   - Rollback requires only application bundle revert or restoring prior save_site_content_draft signature.
-- ============================================================================

begin;

-- Drop legacy 1-argument signature cleanly so PostgREST resolves the 4-argument OCC signature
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

commit;
