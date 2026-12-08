begin;

alter table public.identity_verifications
  drop constraint if exists identity_verifications_status_check;
alter table public.identity_verifications
  add constraint identity_verifications_status_check
  check (status in ('draft','submitted','approved','rejected','changes_requested'));

alter table public.identity_verification_audit
  drop constraint if exists identity_verification_audit_event_check;
alter table public.identity_verification_audit
  add constraint identity_verification_audit_event_check
  check (event in ('draft_created','submitted','provider_result','approved','rejected','changes_requested'));

alter table public.identity_verifications
  add column if not exists requested_fields text[] not null default '{}',
  add column if not exists correction_note text
    check (correction_note is null or length(correction_note) <= 1000);

create index if not exists identity_verifications_customer_history
  on public.identity_verifications(user_id, created_at desc);

create or replace function public.identity_create_draft(p_document_type text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if p_document_type is null or p_document_type not in ('td_national_id','td_passport') then
    raise exception 'Unsupported Chad identity document.' using errcode = '22023';
  end if;
  if exists (select 1 from public.identity_verifications where user_id=v_user and status='submitted') then
    raise exception 'A verification is already awaiting review.' using errcode = 'P0001';
  end if;

  select id into v_id
  from public.identity_verifications
  where user_id=v_user and status='draft'
  order by created_at desc limit 1 for update;

  if v_id is null then
    insert into public.identity_verifications(user_id,document_type,status,requested_fields,correction_note)
    values(v_user,p_document_type,'draft','{}',null)
    returning id into v_id;
    insert into public.identity_verification_audit(verification_id,actor_id,event,detail)
    values(v_id,v_user,'draft_created',jsonb_build_object('reason','customer_edit_or_initial_submission'));
  else
    update public.identity_verifications
      set document_type=p_document_type,updated_at=now()
      where id=v_id;
  end if;

  -- Any new identity revision invalidates the previously approved identity until
  -- this new immutable verification record is reviewed.
  update public.profiles set identity_verified=false where id=v_user and identity_verified is true;

  return jsonb_build_object('id',v_id,'status','draft');
end;
$$;

create or replace function public.identity_review(
  p_verification_id uuid,
  p_decision text,
  p_note text,
  p_requested_fields text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.identity_verifications%rowtype;
  v_latest_id uuid;
  v_fields text[] := coalesce(p_requested_fields,'{}'::text[]);
begin
  if v_user is null or not public.identity_verification_is_admin() then
    raise exception 'Reviewer access required.' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected','changes_requested')
     or length(coalesce(p_note,'')) > 1000
     or (p_decision in ('rejected','changes_requested') and length(trim(coalesce(p_note,'')))=0)
     or (p_decision='changes_requested' and cardinality(v_fields)=0)
     or cardinality(v_fields)>30
     or exists(select 1 from unnest(v_fields) f where f !~ '^[a-z][a-z0-9_]{0,63}$') then
    raise exception 'A valid decision, correction message and field list are required.' using errcode = '22023';
  end if;

  select * into v_row from public.identity_verifications
    where id=p_verification_id for update;
  if not found or v_row.user_id=v_user or v_row.status='draft' then
    raise exception 'Verification is not available for review.' using errcode = 'P0001';
  end if;
  if p_decision='approved' and (
    v_row.provider_status <> 'passed'
    or v_row.document_check_passed is not true
    or v_row.liveness_check_passed is not true
    or v_row.face_match_passed is not true
    or v_row.document_front_path is null
    or (v_row.document_type='td_national_id' and v_row.document_back_path is null)
    or cardinality(v_row.liveness_paths)<1
  ) then
    raise exception 'Approval requires successful document, liveness and face-match checks plus complete evidence.' using errcode = 'P0001';
  end if;

  update public.identity_verifications
  set status=case when p_decision='changes_requested' then 'changes_requested' else p_decision end,
      review_note=nullif(trim(p_note),''),
      correction_note=case when p_decision='changes_requested' then nullif(trim(p_note),'') else correction_note end,
      requested_fields=case when p_decision='changes_requested' then v_fields else '{}'::text[] end,
      reviewed_by=v_user, reviewed_at=now(), updated_at=now()
  where id=p_verification_id;

  -- A decision on an older historical submission must never override the
  -- verification state of a newer draft, pending submission or approved revision.
  select id into v_latest_id
    from public.identity_verifications
    where user_id=v_row.user_id
    order by created_at desc, id desc
    limit 1;
  if v_latest_id=p_verification_id then
    update public.profiles
      set identity_verified=(p_decision='approved')
      where id=v_row.user_id;
  end if;

  insert into public.identity_verification_audit(verification_id,actor_id,event,detail)
  values(
    p_verification_id,v_user,p_decision,
    jsonb_build_object('note',nullif(trim(p_note),''),'requested_fields',
      case when p_decision='changes_requested' then to_jsonb(v_fields) else '[]'::jsonb end,
      'previous_status',v_row.status)
  );
  return jsonb_build_object('id',p_verification_id,'status',
    case when p_decision='changes_requested' then 'changes_requested' else p_decision end,
    'requested_fields',case when p_decision='changes_requested' then to_jsonb(v_fields) else '[]'::jsonb end);
end;
$$;

create or replace function public.famipay_identity_status_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message text;
  v_event text;
  v_key text;
  v_params jsonb := '{}'::jsonb;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status='submitted' then
    v_message := 'Verification submitted. Our team aims to review your documents within 24 hours.';
    v_event := 'identity_submitted'; v_key := 'notifications.identity.submitted';
  elsif new.status='approved' then
    v_message := 'Your identity verification has been approved.';
    v_event := 'identity_verified'; v_key := 'notifications.identity.approved';
  elsif new.status='rejected' then
    v_message := 'Your identity verification was rejected. Open identity verification to review the result.';
    v_event := 'identity_rejected'; v_key := 'notifications.identity.rejected';
  elsif new.status='changes_requested' then
    -- The API creates the localized in-app notification and dispatches push.
    return new;
  else return new;
  end if;
  insert into public.notifications(user_id,order_id,message,category,event_type,translation_key,params,related_reference,dedupe_key)
  values(new.user_id,null,v_message,'account',v_event,v_key,v_params,new.id::text,
    'identity:'||new.id::text||':'||new.status||':'||coalesce(new.reviewed_at::text,''))
  on conflict(dedupe_key) do nothing;
  return new;
end;
$$;

revoke all on function public.identity_create_draft(text) from public, anon, authenticated;
grant execute on function public.identity_create_draft(text) to authenticated, service_role;
revoke all on function public.identity_review(uuid,text,text,text[]) from public, anon, authenticated;
grant execute on function public.identity_review(uuid,text,text,text[]) to authenticated, service_role;

commit;