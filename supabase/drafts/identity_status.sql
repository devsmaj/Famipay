begin;
create table public.famipay_identity_reviews (
 user_id uuid primary key references auth.users(id) on delete cascade,
 status text not null default 'unverified' check(status in ('unverified','pending','verified','rejected')),
 updated_at timestamptz not null default now()
);
alter table public.famipay_identity_reviews enable row level security;
revoke all on public.famipay_identity_reviews from public,anon,authenticated,service_role;
grant select on public.famipay_identity_reviews to service_role;
create function public.famipay_identity_status(p_user uuid) returns text language sql stable security invoker set search_path='' as $$ select coalesce((select status from public.famipay_identity_reviews where user_id=p_user),'unverified') $$;
revoke all on function public.famipay_identity_status(uuid) from public,anon,authenticated;
grant execute on function public.famipay_identity_status(uuid) to service_role;
commit;
