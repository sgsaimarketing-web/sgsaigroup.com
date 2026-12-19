-- ============================================================================
-- SGS AI Group V1.4 Phase 4.1 — Full-Dataset Enquiry BI Aggregation RPC
-- Additive, non-destructive migration. Never truncates analytics at 1,000 rows.
-- Run as project owner/postgres in Supabase SQL Editor.
-- ============================================================================

create or replace function public.get_contact_enquiries_bi_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not public.is_cms_admin() then
    raise exception 'Permission denied: administrator privileges required to query enquiry intelligence.'
      using errcode = '42501';
  end if;

  with summary as (
    select
      count(*)::int as total_enquiries,
      count(*) filter (where status = 'new')::int as new_count,
      count(*) filter (where status = 'contacted')::int as contacted_count,
      count(*) filter (where status = 'qualified')::int as qualified_count,
      count(*) filter (where status = 'archived')::int as archived_count,
      count(*) filter (where notification_status in ('failed', 'skipped'))::int as failed_or_skipped_alerts,
      count(*) filter (where notification_status = 'pending')::int as pending_alerts,
      count(*) filter (where notification_status = 'sent')::int as sent_alerts,
      count(*) filter (where created_at >= (now() - interval '7 days') and created_at <= now())::int as recent_7_days_count,
      count(*) filter (where created_at >= (now() - interval '14 days') and created_at < (now() - interval '7 days'))::int as previous_7_days_count,
      count(*) filter (
        where nullif(trim(coalesce(source_page, '')), '') is null
          and nullif(trim(coalesce(utm_source, '')), '') is null
          and nullif(trim(coalesce(utm_campaign, '')), '') is null
      )::int as attribution_protected_count
    from public.contact_enquiries
  ),
  days as (
    select generate_series(
      ((now() at time zone 'UTC')::date - 13),
      (now() at time zone 'UTC')::date,
      interval '1 day'
    )::date as utc_day
  ),
  daily_counts as (
    select
      (created_at at time zone 'UTC')::date as utc_day,
      count(*)::int as cnt
    from public.contact_enquiries
    where created_at >= (((now() at time zone 'UTC')::date - 13)::timestamp at time zone 'UTC')
    group by 1
  ),
  daily_trend as (
    select jsonb_agg(
      jsonb_build_object(
        'dateKey', to_char(d.utc_day, 'YYYY-MM-DD'),
        'label', to_char(d.utc_day, 'Mon FMDD'),
        'count', coalesce(dc.cnt, 0)
      )
      order by d.utc_day asc
    ) as items
    from days d
    left join daily_counts dc on dc.utc_day = d.utc_day
  ),
  services as (
    select
      coalesce(nullif(trim(service_category), ''), 'Unspecified') as label,
      count(*)::int as cnt
    from public.contact_enquiries
    group by 1
    order by cnt desc, label asc
    limit 8
  ),
  distinct_services as (
    select jsonb_agg(distinct trim(service_category) order by trim(service_category)) as items
    from public.contact_enquiries
    where nullif(trim(coalesce(service_category, '')), '') is not null
  ),
  pages as (
    select
      trim(source_page) as label,
      count(*)::int as cnt
    from public.contact_enquiries
    where nullif(trim(coalesce(source_page, '')), '') is not null
    group by 1
    order by cnt desc, label asc
    limit 6
  ),
  campaigns as (
    select
      concat_ws(
        ' / ',
        nullif(trim(coalesce(utm_source, '')), ''),
        nullif(trim(coalesce(utm_medium, '')), ''),
        nullif(trim(coalesce(utm_campaign, '')), '')
      ) as label,
      count(*)::int as cnt
    from public.contact_enquiries
    where nullif(trim(coalesce(utm_source, '')), '') is not null
       or nullif(trim(coalesce(utm_campaign, '')), '') is not null
    group by 1
    order by cnt desc, label asc
    limit 6
  )
  select jsonb_build_object(
    'total_enquiries', s.total_enquiries,
    'new_count', s.new_count,
    'contacted_count', s.contacted_count,
    'qualified_count', s.qualified_count,
    'archived_count', s.archived_count,
    'active_pipeline_count', (s.new_count + s.contacted_count + s.qualified_count),
    'progressed_rate_pct', case
      when s.total_enquiries > 0
        then round(((s.contacted_count + s.qualified_count)::numeric / s.total_enquiries::numeric) * 100)::int
      else 0
    end,
    'failed_or_skipped_alerts', s.failed_or_skipped_alerts,
    'pending_alerts', s.pending_alerts,
    'sent_alerts', s.sent_alerts,
    'recent_7_days_count', s.recent_7_days_count,
    'previous_7_days_count', s.previous_7_days_count,
    'attribution_protected_count', s.attribution_protected_count,
    'daily_trend', coalesce(dt.items, '[]'::jsonb),
    'service_breakdown', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'label', sv.label,
            'count', sv.cnt,
            'sharePct', case when s.total_enquiries > 0 then round((sv.cnt::numeric / s.total_enquiries::numeric) * 100)::int else 0 end
          )
        )
        from services sv
      ),
      '[]'::jsonb
    ),
    'top_landing_pages', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'label', pg.label,
            'count', pg.cnt,
            'sharePct', case when s.total_enquiries > 0 then round((pg.cnt::numeric / s.total_enquiries::numeric) * 100)::int else 0 end
          )
        )
        from pages pg
      ),
      '[]'::jsonb
    ),
    'top_campaigns', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'label', cp.label,
            'count', cp.cnt,
            'sharePct', case when s.total_enquiries > 0 then round((cp.cnt::numeric / s.total_enquiries::numeric) * 100)::int else 0 end
          )
        )
        from campaigns cp
      ),
      '[]'::jsonb
    ),
    'service_categories', coalesce(ds.items, '[]'::jsonb)
  )
  into v_result
  from summary s
  cross join daily_trend dt
  cross join distinct_services ds;

  return v_result;
end;
$$;

revoke all on function public.get_contact_enquiries_bi_summary() from public;
revoke all on function public.get_contact_enquiries_bi_summary() from anon;
grant execute on function public.get_contact_enquiries_bi_summary() to authenticated;
