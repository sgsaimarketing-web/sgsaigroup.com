-- ============================================================================
-- SGS AI Group CMS — V1.1 Phase 1 Additive Migration (Hardened)
-- 1. Authoritative atomic publishing RPC (public.publish_site_content_draft)
--    with optimistic draft-revision concurrency, server-side payload validation,
--    verified JWT audit identity, and explicit authenticated-only execution grants.
-- 2. Align cms-media storage bucket single-file limit to 50 MB (52,428,800 bytes)
--
-- Non-destructive: Preserves all existing tables, live content, RLS policies,
-- administrator accounts, stored objects, and version history rows.
--
-- Rollback instructions:
--   revoke all on function public.publish_site_content_draft(jsonb, timestamptz) from authenticated;
--   drop function if exists public.publish_site_content_draft(jsonb, timestamptz);
--   -- Optionally restore prior bucket limit if needed on Pro storage plans:
--   -- update storage.buckets set file_size_limit = 524288000 where id = 'cms-media';
-- ============================================================================

-- Remove any prior 2-argument (jsonb, text) signature that accepted client-supplied actor_email
drop function if exists public.publish_site_content_draft(jsonb, text);

create or replace function public.publish_site_content_draft(
  next_data jsonb,
  expected_draft_updated_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_live_data jsonb;
  v_draft_updated_at timestamptz;
  v_actor text;
  v_now timestamptz := now();
  v_draft_consumed boolean := false;
begin
  -- 1. Enforce database-level administrator authorization
  if not public.is_cms_admin() then
    raise exception 'Administrator privileges required.' using errcode = '42501';
  end if;

  -- 2. Derive audit identity strictly from verified Supabase JWT authentication context
  v_actor := coalesce(
    nullif(trim(coalesce(auth.jwt() ->> 'email', '')), ''),
    nullif(trim(coalesce(auth.uid()::text, '')), ''),
    'authenticated-admin'
  );

  -- 3. Server-side SiteData structure & permanent media URL validation
  if next_data is null
     or jsonb_typeof(next_data) <> 'object'
     or jsonb_typeof(next_data -> 'config') <> 'object'
     or jsonb_typeof(next_data -> 'hero') <> 'object'
     or jsonb_typeof(next_data -> 'whoWeAre') <> 'object'
     or jsonb_typeof(next_data -> 'industries') <> 'object'
     or jsonb_typeof(next_data -> 'expertise') <> 'object'
     or jsonb_typeof(next_data -> 'contact') <> 'object'
     or jsonb_typeof(next_data -> 'workCategories') <> 'array'
     or jsonb_typeof(next_data -> 'caseStudies') <> 'array' then
    raise exception 'Invalid SiteData snapshot: all core sections, categories, and caseStudies are required.' using errcode = '22023';
  end if;

  if next_data::text ~* '"(blob:|filesystem:|data:video/)' then
    raise exception 'Invalid SiteData snapshot: temporary preview media URLs (blob/filesystem/video data URL) must finish uploading before publishing live.' using errcode = '22023';
  end if;

  -- 4. Lock the draft row and validate optimistic concurrency revision
  select updated_at into v_draft_updated_at
  from public.site_content
  where id = 'draft'
  for update;

  if expected_draft_updated_at is not null
     and v_draft_updated_at is not null
     and abs(extract(epoch from (v_draft_updated_at - expected_draft_updated_at))) > 0.001 then
    raise exception 'Draft conflict: a newer draft revision (%) exists. Review or save again before publishing.', v_draft_updated_at using errcode = '40001';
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

  -- 7. Remove the consumed draft only if its revision still matches our locked expectation
  if v_draft_updated_at is not null and (
    expected_draft_updated_at is null
    or abs(extract(epoch from (v_draft_updated_at - expected_draft_updated_at))) <= 0.001
  ) then
    delete from public.site_content
    where id = 'draft';
    v_draft_consumed := found;
  end if;

  return jsonb_build_object(
    'ok', true,
    'updated_at', v_now,
    'live_revision', md5(next_data::text),
    'version_archived', v_live_data is not null,
    'draft_consumed', v_draft_consumed
  );
end;
$$;

revoke all on function public.publish_site_content_draft(jsonb, timestamptz) from public;
revoke all on function public.publish_site_content_draft(jsonb, timestamptz) from anon;
grant execute on function public.publish_site_content_draft(jsonb, timestamptz) to authenticated;

-- Align cms-media bucket limit to 50 MB (52,428,800 bytes) without affecting existing objects
update storage.buckets
set file_size_limit = 52428800
where id = 'cms-media'
  and (file_size_limit is null or file_size_limit <> 52428800);
