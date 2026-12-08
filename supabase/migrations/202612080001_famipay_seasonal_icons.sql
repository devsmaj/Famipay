begin;

-- Preserve the legacy singleton and its dependent objects before creating the catalog.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='famipay_seasonal_icon' and column_name='icon')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='famipay_seasonal_icon' and column_name='icon_key') then
    alter table public.famipay_seasonal_icon rename to famipay_seasonal_icon_legacy;
  end if;
end $$;

create table if not exists public.famipay_seasonal_icon (
  icon_key text primary key check (icon_key in ('original','christmas','new_year','ramadan','eid','chad_independence')),
  asset_path text not null check (asset_path ~ '^[A-Za-z0-9_./-]+$'),
  asset_url text not null check (asset_url ~ '^https://|^/|^assets/'),
  active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or starts_at < ends_at),
  check (icon_key = 'original' or (starts_at is null and ends_at is null) or ends_at is not null)
);

insert into public.famipay_seasonal_icon (icon_key, asset_path, asset_url)
values
 ('original','assets/seasonal-icons/original.png','assets/seasonal-icons/original.png'),
 ('christmas','assets/seasonal-icons/christmas.png','assets/seasonal-icons/christmas.png'),
 ('new_year','assets/seasonal-icons/new_year.png','assets/seasonal-icons/new_year.png'),
 ('ramadan','assets/seasonal-icons/ramadan.png','assets/seasonal-icons/ramadan.png'),
 ('eid','assets/seasonal-icons/eid.png','assets/seasonal-icons/eid.png'),
 ('chad_independence','assets/seasonal-icons/chad_independence.png','assets/seasonal-icons/chad_independence.png')
on conflict (icon_key) do nothing;

-- Import the previous selection without discarding its dates.
do $$
begin
  if to_regclass('public.famipay_seasonal_icon_legacy') is not null then
    update public.famipay_seasonal_icon s
    set starts_at = l.starts_at, ends_at = l.ends_at,
        active = (l.starts_at is null and l.ends_at is null and s.icon_key <> 'original')
    from public.famipay_seasonal_icon_legacy l
    where l.id=1 and s.icon_key = case l.icon when 'newyear' then 'new_year' when 'independence' then 'chad_independence' else l.icon end
      and (l.ends_at is not null or l.starts_at is null or s.icon_key='original');
  end if;
end $$;

alter table public.famipay_seasonal_icon enable row level security;
revoke all on public.famipay_seasonal_icon from anon, authenticated;
grant select on public.famipay_seasonal_icon to authenticated;
drop policy if exists famipay_seasonal_icon_admin_read on public.famipay_seasonal_icon;
create policy famipay_seasonal_icon_admin_read on public.famipay_seasonal_icon
  for select to authenticated using (private.has_role('admin'));

create or replace function public.famipay_seasonal_icon_current()
returns table (icon_key text, asset_path text, asset_url text, resolved_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public, private
as $$
  select s.icon_key, s.asset_path, s.asset_url, now()
  from public.famipay_seasonal_icon s
  where s.icon_key = coalesce((
    select c.icon_key
    from public.famipay_seasonal_icon c
    where c.icon_key <> 'original'
      and (c.active or (c.starts_at is not null and c.starts_at <= now() and c.ends_at > now()))
    order by c.starts_at desc nulls last, c.updated_at desc
    limit 1
  ), 'original')
  limit 1;
$$;

revoke all on function public.famipay_seasonal_icon_current() from public;
grant execute on function public.famipay_seasonal_icon_current() to anon, authenticated;

create or replace function public.famipay_seasonal_icon_activate(p_icon_key text)
returns public.famipay_seasonal_icon
language plpgsql security definer set search_path = pg_catalog, public, private
as $$
declare result public.famipay_seasonal_icon;
begin
  if private.has_role('admin') is distinct from true then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_icon_key not in ('original','christmas','new_year','ramadan','eid','chad_independence') then raise exception 'Unsupported seasonal icon'; end if;
  update public.famipay_seasonal_icon set active = false, starts_at = null, ends_at = null, updated_by = auth.uid(), updated_at = now();
  update public.famipay_seasonal_icon set active = (p_icon_key <> 'original'), updated_by = auth.uid(), updated_at = now()
    where icon_key = p_icon_key returning * into result;
  if result.icon_key is null then raise exception 'Seasonal icon not found'; end if;
  insert into public.admin_audit(actor_id, action, target_id, data)
    values (auth.uid(), 'seasonal_icon_activate', null, jsonb_build_object('icon_key', p_icon_key));
  return result;
end;
$$;

create or replace function public.famipay_seasonal_icon_schedule(p_icon_key text, p_starts_at timestamptz, p_ends_at timestamptz)
returns public.famipay_seasonal_icon
language plpgsql security definer set search_path = pg_catalog, public, private
as $$
declare result public.famipay_seasonal_icon;
begin
  if private.has_role('admin') is distinct from true then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_icon_key not in ('christmas','new_year','ramadan','eid','chad_independence') then raise exception 'Only seasonal icons can be scheduled'; end if;
  if p_starts_at is null or p_ends_at is null or p_starts_at >= p_ends_at then raise exception 'Start date must be before end date'; end if;
  if p_ends_at <= now() then raise exception 'End date must be in the future'; end if;
  lock table public.famipay_seasonal_icon in share row exclusive mode;
  if exists (select 1 from public.famipay_seasonal_icon s where s.icon_key <> p_icon_key and s.icon_key <> 'original'
    and s.starts_at is not null and s.ends_at is not null and tstzrange(s.starts_at, s.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')) then
    raise exception 'Seasonal icon dates overlap another schedule';
  end if;
  update public.famipay_seasonal_icon set active = false, updated_by = auth.uid(), updated_at = now();
  update public.famipay_seasonal_icon set starts_at = p_starts_at, ends_at = p_ends_at, updated_by = auth.uid(), updated_at = now()
    where icon_key = p_icon_key returning * into result;
  if result.icon_key is null then raise exception 'Seasonal icon not found'; end if;
  insert into public.admin_audit(actor_id, action, target_id, data)
    values (auth.uid(), 'seasonal_icon_schedule', null, jsonb_build_object('icon_key', p_icon_key, 'starts_at', p_starts_at, 'ends_at', p_ends_at, 'timezone', 'Africa/Ndjamena'));
  return result;
end;
$$;

create or replace function public.famipay_seasonal_icon_reset(p_icon_key text)
returns public.famipay_seasonal_icon
language plpgsql security definer set search_path = pg_catalog, public, private
as $$
declare result public.famipay_seasonal_icon;
begin
  if private.has_role('admin') is distinct from true then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_icon_key not in ('original','christmas','new_year','ramadan','eid','chad_independence') then raise exception 'Unsupported seasonal icon'; end if;
  update public.famipay_seasonal_icon set active = false, starts_at = null, ends_at = null, updated_by = auth.uid(), updated_at = now()
    where icon_key = p_icon_key returning * into result;
  if result.icon_key is null then raise exception 'Seasonal icon not found'; end if;
  if p_icon_key = 'original' then update public.famipay_seasonal_icon set active = false, starts_at = null, ends_at = null, updated_by = auth.uid(), updated_at = now(); end if;
  insert into public.admin_audit(actor_id, action, target_id, data)
    values (auth.uid(), 'seasonal_icon_reset', null, jsonb_build_object('icon_key', p_icon_key));
  return result;
end;
$$;

revoke all on function public.famipay_seasonal_icon_activate(text), public.famipay_seasonal_icon_schedule(text,timestamptz,timestamptz), public.famipay_seasonal_icon_reset(text) from public, anon, authenticated;
grant execute on function public.famipay_seasonal_icon_activate(text), public.famipay_seasonal_icon_schedule(text,timestamptz,timestamptz), public.famipay_seasonal_icon_reset(text) to authenticated;

commit;
