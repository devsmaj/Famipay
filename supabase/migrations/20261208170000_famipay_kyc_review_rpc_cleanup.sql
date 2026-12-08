begin;

-- Remove the legacy three-argument reviewer RPC. All application calls now
-- include the explicit requested-fields array and use the correction-aware
-- authorization, history, and latest-revision checks.
drop function if exists public.identity_review(uuid,text,text);

revoke all on function public.identity_review(uuid,text,text,text[]) from public, anon;
grant execute on function public.identity_review(uuid,text,text,text[]) to authenticated, service_role;

commit;