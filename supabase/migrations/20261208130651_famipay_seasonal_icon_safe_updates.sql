-- Supabase's safe-update guard rejects UPDATE statements without a WHERE clause.
-- These catalog-wide resets are intentional; WHERE true makes that explicit.

create or replace function public.famipay_seasonal_icon_activate(p_icon_key text)
returns public.famipay_seasonal_icon
language plpgsql security definer set search_path = pg_catalog, public, private
as $$
declare result public.famipay_seasonal_icon;
begin
  if private.has_role('admin') is distinct from true then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_icon_key not in ('original','christmas','new_year','ramadan','eid','chad_independence') then raise exception 'Unsupported seasonal icon'; end if;
  update public.famipay_seasonal_icon set active = false, starts_at = null, ends_at = null, updated_by = auth.uid(), updated_at = now()
    where true;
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
    raise exception 'Seasonal icon dates overlap another schedule'; end if;
  update public.famipay_seasonal_icon set active = false, updated_by = auth.uid(), updated_at = now()
    where true;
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
  if p_icon_key = 'original' then update public.famipay_seasonal_icon set active = false, starts_at = null, ends_at = null, updated_by = auth.uid(), updated_at = now() where true; end if;
  insert into public.admin_audit(actor_id, action, target_id, data)
    values (auth.uid(), 'seasonal_icon_reset', null, jsonb_build_object('icon_key', p_icon_key));
  return result;
end;
$$;
