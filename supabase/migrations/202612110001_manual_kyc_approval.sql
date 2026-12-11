begin;
alter table public.identity_verifications
  add column if not exists manual_review boolean not null default false,
  add column if not exists manual_document_verified boolean not null default false,
  add column if not exists manual_liveness_verified boolean not null default false,
  add column if not exists manual_face_match_verified boolean not null default false,
  add column if not exists manual_review_note text check (manual_review_note is null or length(manual_review_note) <= 1000),
  add column if not exists manual_reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists manual_reviewed_at timestamptz;
drop function if exists public.identity_review(uuid,text,text,text[]);
drop function if exists public.identity_review(uuid,text,text,text[],boolean,boolean,boolean,boolean);
create function public.identity_review(
  p_reviewer_id uuid,p_verification_id uuid,p_decision text,p_note text,p_requested_fields text[] default '{}',
  p_manual_review boolean default false,p_manual_document_verified boolean default false,
  p_manual_liveness_verified boolean default false,p_manual_face_match_verified boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := p_reviewer_id;
  v_row public.identity_verifications%rowtype;
  v_latest_id uuid;
  v_fields text[] := coalesce(p_requested_fields,'{}'::text[]);
begin
  if v_user is null or not exists (select 1 from public.profiles p where p.id=v_user and p.role='admin' and p.active is true) then
    raise exception 'Reviewer access required.' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected','changes_requested')
     or length(coalesce(p_note,'')) > 1000
     or (p_decision in ('rejected','changes_requested') and length(trim(coalesce(p_note,'')))=0)
     or (p_decision='changes_requested' and cardinality(v_fields)=0)
     or cardinality(v_fields)>30
     or exists(select 1 from unnest(v_fields) f where f !~ '^[a-z][a-z0-9_]{0,63}$')
     or (p_manual_review and p_decision <> 'approved') then
    raise exception 'A valid decision, correction message and field list are required.' using errcode = '22023';
  end if;
  select * into v_row from public.identity_verifications where id=p_verification_id for update;
  if not found or v_row.user_id=v_user or v_row.status <> 'submitted' then
    raise exception 'Verification is not available for review.' using errcode = 'P0001';
  end if;
  if p_decision='approved' and (
    v_row.document_front_path is null
    or (v_row.document_type='td_national_id' and v_row.document_back_path is null)
    or cardinality(v_row.liveness_paths)<1
  ) then raise exception 'Required identity document and liveness evidence is missing.' using errcode = 'P0001'; end if;
  if p_decision='approved' and p_manual_review and (
    p_manual_document_verified is not true or p_manual_liveness_verified is not true
    or p_manual_face_match_verified is not true or nullif(trim(p_note),'') is null
  ) then raise exception 'Manual approval requires documented document, liveness and face-match verification.' using errcode = 'P0001'; end if;
  if p_decision='approved' and not p_manual_review and (
    v_row.provider_status <> 'passed' or v_row.document_check_passed is not true
    or v_row.liveness_check_passed is not true or v_row.face_match_passed is not true
  ) then raise exception 'Automated approval requires successful provider document, liveness and face-match checks.' using errcode = 'P0001'; end if;
  update public.identity_verifications
  set status=case when p_decision='changes_requested' then 'changes_requested' else p_decision end,
      review_note=nullif(trim(p_note),''),correction_note=case when p_decision='changes_requested' then nullif(trim(p_note),'') else correction_note end,
      requested_fields=case when p_decision='changes_requested' then v_fields else '{}'::text[] end,
      reviewed_by=v_user,reviewed_at=now(),
      manual_review=(p_decision='approved' and p_manual_review),
      manual_document_verified=(p_decision='approved' and p_manual_review and p_manual_document_verified),
      manual_liveness_verified=(p_decision='approved' and p_manual_review and p_manual_liveness_verified),
      manual_face_match_verified=(p_decision='approved' and p_manual_review and p_manual_face_match_verified),
      manual_review_note=case when p_decision='approved' and p_manual_review then nullif(trim(p_note),'') else null end,
      manual_reviewed_by=case when p_decision='approved' and p_manual_review then v_user else null end,
      manual_reviewed_at=case when p_decision='approved' and p_manual_review then now() else null end,
      updated_at=now()
  where id=p_verification_id;
  select id into v_latest_id from public.identity_verifications
    where user_id=v_row.user_id order by created_at desc,id desc limit 1;
  if v_latest_id=p_verification_id then
    update public.profiles set identity_verified=(p_decision='approved') where id=v_row.user_id;
  end if;
  insert into public.identity_verification_audit(verification_id,actor_id,event,detail)
  values(p_verification_id,v_user,p_decision,jsonb_build_object(
    'note',nullif(trim(p_note),''),'requested_fields',case when p_decision='changes_requested' then to_jsonb(v_fields) else '[]'::jsonb end,
    'previous_status',v_row.status,'review_method',case when p_decision='approved' and p_manual_review then 'manual' when p_decision='approved' then 'automated_provider' else 'administrator' end,
    'manual_evidence',case when p_decision='approved' and p_manual_review then
      jsonb_build_object('document_verified',p_manual_document_verified,'liveness_verified',p_manual_liveness_verified,'face_match_verified',p_manual_face_match_verified)
      else '{}'::jsonb end));
  return jsonb_build_object('id',p_verification_id,'status',case when p_decision='changes_requested' then 'changes_requested' else p_decision end,
    'manual_review',p_decision='approved' and p_manual_review,'provider_status',v_row.provider_status,
    'requested_fields',case when p_decision='changes_requested' then to_jsonb(v_fields) else '[]'::jsonb end);
end;
$$;
revoke all on function public.identity_review(uuid,uuid,text,text,text[],boolean,boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.identity_review(uuid,uuid,text,text,text[],boolean,boolean,boolean,boolean) to service_role;
commit;