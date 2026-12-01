-- Receive-money requests are informational only and do not settle or credit funds.
create table if not exists public.famipay_receive_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount bigint not null check (amount > 0 and amount <= 100000000),
  currency text not null default 'XAF' check (currency = 'XAF'),
  note text check (note is null or char_length(note) <= 140),
  status text not null default 'open' check (status in ('open','cancelled','paid')),
  created_at timestamptz not null default now()
);
create index if not exists famipay_receive_requests_user_created_idx
  on public.famipay_receive_requests (user_id, created_at desc);
alter table public.famipay_receive_requests enable row level security;
drop policy if exists famipay_receive_requests_read_own on public.famipay_receive_requests;
create policy famipay_receive_requests_read_own on public.famipay_receive_requests
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists famipay_receive_requests_insert_own on public.famipay_receive_requests;
create policy famipay_receive_requests_insert_own on public.famipay_receive_requests
  for insert to authenticated with check (auth.uid() = user_id);
grant select, insert on public.famipay_receive_requests to authenticated;
create or replace function public.famipay_receive_request_create(p_user uuid, p_amount bigint, p_note text)
returns public.famipay_receive_requests language plpgsql security invoker set search_path = public
as $$
declare created public.famipay_receive_requests;
begin
  if auth.uid() is null or auth.uid() <> p_user then raise exception 'not authorized' using errcode='42501'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 100000000 then raise exception 'invalid amount' using errcode='22023'; end if;
  insert into public.famipay_receive_requests(user_id,amount,note)
    values(p_user,p_amount,nullif(left(coalesce(p_note,''),140),'')) returning * into created;
  return created;
end;
$$;
revoke all on function public.famipay_receive_request_create(uuid,bigint,text) from public;
grant execute on function public.famipay_receive_request_create(uuid,bigint,text) to authenticated;
