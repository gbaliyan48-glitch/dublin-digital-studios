-- Live activity feed for /admin: every event except 'engage', newest first, paged (applied Dec 20, 2026).
create or replace function public.admin_activity(before_ts timestamptz default null, before_id bigint default null, lim integer default 100)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'not authorized' using errcode = '42501'; end if;
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(x order by x.ts desc, x.id desc) from (
        select id, ts, type, path, country, city, device, ref_host, label
        from public.events
        where type <> 'engage'
          and (before_ts is null or (ts, id) < (before_ts, coalesce(before_id, 9223372036854775807)))
        order by ts desc, id desc
        limit greatest(1, least(coalesce(lim, 100), 500))) x), '[]'::jsonb),
    'total', (select count(*) from public.events where type <> 'engage')
  ) into r;
  return r;
end $function$;
revoke all on function public.admin_activity(timestamptz, bigint, integer) from public, anon;
grant execute on function public.admin_activity(timestamptz, bigint, integer) to authenticated, service_role;
create index if not exists events_ts_id_idx on public.events (ts desc, id desc);
