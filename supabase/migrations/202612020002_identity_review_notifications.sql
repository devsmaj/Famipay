begin;
create or replace function public.famipay_identity_status_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_message text;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status = 'submitted' then
    v_message := 'Verification submitted. Our team aims to review your documents within 24 hours.';
  elsif new.status = 'approved' then
    v_message := 'Your identity verification has been approved.';
  elsif new.status = 'rejected' then
    v_message := 'Your identity verification was rejected. Open identity verification to review the result.';
  else return new;
  end if;
  insert into public.notifications(user_id,order_id,message,category,event_type,translation_key,params,related_reference,dedupe_key)
  values(new.user_id,null,v_message,'account','identity_' || new.status,null,'{}'::jsonb,new.id::text,'identity:' || new.id::text || ':' || new.status)
  on conflict (dedupe_key) do nothing;
  return new;
end;
$$;
revoke all on function public.famipay_identity_status_notification() from public, anon, authenticated;
drop trigger if exists famipay_identity_status_notification on public.identity_verifications;
create trigger famipay_identity_status_notification after update of status on public.identity_verifications
for each row execute function public.famipay_identity_status_notification();
commit;
