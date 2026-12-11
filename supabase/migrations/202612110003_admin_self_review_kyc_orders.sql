begin;

-- Admins may review their own KYC only through the same evidence and audit
-- requirements as every other submission. The actor/subject relationship is
-- explicitly recorded for later compliance review.
create or replace function public.identity_review(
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
  if not found then
    raise exception 'Verification is not available for review.' using errcode = 'P0001';
  end if;
  if v_row.status='approved' and p_decision='approved' then
    return jsonb_build_object('id',p_verification_id,'status','approved','already_reviewed',true,
      'manual_review',coalesce(v_row.manual_review,false),'provider_status',v_row.provider_status);
  end if;
  if v_row.status <> 'submitted' then
    raise exception 'This verification is no longer awaiting review. Refresh the review queue.' using errcode = 'P0001';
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
    'self_review',v_row.user_id=v_user,
    'manual_evidence',case when p_decision='approved' and p_manual_review then
      jsonb_build_object('document_verified',p_manual_document_verified,'liveness_verified',p_manual_liveness_verified,'face_match_verified',p_manual_face_match_verified)
      else '{}'::jsonb end));
  return jsonb_build_object('id',p_verification_id,'status',case when p_decision='changes_requested' then 'changes_requested' else p_decision end,
    'manual_review',p_decision='approved' and p_manual_review,'self_review',v_row.user_id=v_user,'provider_status',v_row.provider_status,
    'requested_fields',case when p_decision='changes_requested' then to_jsonb(v_fields) else '[]'::jsonb end);
end;
$$;
revoke all on function public.identity_review(uuid,uuid,text,text,text[],boolean,boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.identity_review(uuid,uuid,text,text,text[],boolean,boolean,boolean,boolean) to service_role;

-- Admin order review action. It records the admin actor in order_events via
-- the existing orders trigger and preserves the existing state machine.
create or replace function public.admin_action(p_action text,p_id uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.restaurants; z public.delivery_zones; o public.orders; v_next text;
begin
 if not private.has_role('admin') then raise exception 'Admin access required' using errcode='42501'; end if;
 insert into public.admin_audit(actor_id,action,target_id,data) values(auth.uid(),p_action,p_id,p_data);
 case p_action
 when 'profile' then
  if p_id=auth.uid() then raise exception 'Cannot change own access'; end if;
  update public.profiles set role=coalesce(p_data->>'role',role),active=coalesce((p_data->>'active')::boolean,active) where id=p_id;
 when 'restaurant' then
  if not exists(select 1 from public.profiles where id=(p_data->>'owner_id')::uuid and active and role='restaurant_owner') then raise exception 'Verified owner required'; end if;
  insert into public.restaurants(id,owner_id,name,cuisine,description,image,latitude,longitude,preparation_minutes,commission_bps,approved,available)
  values(coalesce(p_id,gen_random_uuid()),(p_data->>'owner_id')::uuid,p_data->>'name',coalesce(p_data->>'cuisine',''),coalesce(p_data->>'description',''),p_data->>'image',
  (p_data->>'latitude')::double precision,(p_data->>'longitude')::double precision,(p_data->>'preparation_minutes')::integer,(p_data->>'commission_bps')::integer,
  coalesce((p_data->>'approved')::boolean,false),coalesce((p_data->>'available')::boolean,false))
  on conflict(id) do update set owner_id=excluded.owner_id,name=excluded.name,cuisine=excluded.cuisine,description=excluded.description,image=excluded.image,latitude=excluded.latitude,longitude=excluded.longitude,
  preparation_minutes=excluded.preparation_minutes,commission_bps=excluded.commission_bps,approved=excluded.approved,available=excluded.available returning * into r;
  return to_jsonb(r);
 when 'verify_menu' then update public.menu_items set verified=(p_data->>'verified')::boolean where id=p_id;
 when 'zone' then
  insert into public.delivery_zones(id,name,min_lat,max_lat,min_lng,max_lng,base_fee,per_km,max_distance_m,active)
  values(coalesce(p_id,gen_random_uuid()),p_data->>'name',(p_data->>'min_lat')::double precision,(p_data->>'max_lat')::double precision,(p_data->>'min_lng')::double precision,(p_data->>'max_lng')::double precision,
  (p_data->>'base_fee')::integer,(p_data->>'per_km')::integer,(p_data->>'max_distance_m')::integer,(p_data->>'active')::boolean)
  on conflict(id) do update set name=excluded.name,min_lat=excluded.min_lat,max_lat=excluded.max_lat,min_lng=excluded.min_lng,max_lng=excluded.max_lng,base_fee=excluded.base_fee,per_km=excluded.per_km,max_distance_m=excluded.max_distance_m,active=excluded.active returning * into z;
  return to_jsonb(z);
 when 'assign_rider' then
  if not exists(select 1 from public.profiles where id=(p_data->>'rider_id')::uuid and role='rider' and active) then raise exception 'Active rider required'; end if;
  select * into o from public.orders where id=p_id for update;
  if o.status not in ('accepted','preparing','ready') then raise exception 'Order not assignable'; end if;
  update public.orders set rider_id=(p_data->>'rider_id')::uuid,updated_at=now() where id=p_id;
  delete from public.rider_locations where order_id=p_id;
 when 'review_order' then
  v_next:=p_data->>'status';
  if v_next not in ('accepted','preparing','ready','cancelled') then raise exception 'Unsupported admin order decision'; end if;
  select * into o from public.orders where id=p_id for update;
  if o.id is null then raise exception 'Order not found'; end if;
  if not ((o.status='pending' and v_next in ('accepted','cancelled'))
       or (o.status='accepted' and v_next in ('preparing','cancelled'))
       or (o.status='preparing' and v_next in ('ready','cancelled'))
       or (o.status='ready' and v_next='cancelled')) then
    raise exception 'Invalid admin order transition' using errcode='P0001';
  end if;
  if v_next='cancelled' and length(trim(coalesce(p_data->>'reason','')))<3 then
    raise exception 'Cancellation reason required' using errcode='22023';
  end if;
  update public.orders set status=v_next,updated_at=now() where id=p_id;
  if v_next='cancelled' then
    update public.payments set status=case when status in ('paid','collected') then 'refund_pending' else 'cancelled' end,updated_at=now() where order_id=p_id;
    insert into public.refunds(order_id,amount,reason)
      select o.id,o.total,trim(p_data->>'reason')
      where exists(select 1 from public.payments where order_id=o.id and status='refund_pending')
      on conflict(order_id) do nothing;
  end if;
  return jsonb_build_object('id',p_id,'status',v_next,'reviewed_by',auth.uid(),'self_review',o.customer_id=auth.uid());
 when 'reconcile_cash' then
  update public.payments set status='paid',reconciled_by=auth.uid(),updated_at=now() where order_id=p_id and method='cash_on_delivery' and status='collected';
  if not found then raise exception 'No collected cash to reconcile'; end if;
 when 'review_refund' then
  update public.refunds set status=case when p_data->>'status'='rejected' then 'rejected' else 'reviewed' end where id=p_id and status='requested';
 when 'record_cash_refund' then
  if length(trim(coalesce(p_data->>'reference','')))<3 or length(p_data->>'reference')>200 then raise exception 'Completed cash refund receipt required'; end if;
  select o2.* into o from public.orders o2 join public.refunds f on f.order_id=o2.id where f.id=p_id and f.status='reviewed' for update of o2;
  if o.id is null or o.payment_method<>'cash_on_delivery' or not exists(select 1 from public.payments where order_id=o.id and status in ('paid','collected','refund_pending')) then raise exception 'No reviewed cash refund to record'; end if;
  update public.refunds set status='refunded',resolution_reference=trim(p_data->>'reference'),resolved_by=auth.uid(),resolved_at=now() where id=p_id;
  update public.payments set status='refunded',updated_at=now() where order_id=o.id;
 when 'reset_delivery_code' then
  if not exists(select 1 from public.orders where id=p_id and status='picked_up') then raise exception 'Active delivery required'; end if;
  update private.delivery_codes set attempts=0,code=lpad(((('x'||substr(replace(gen_random_uuid()::text,'-',''),1,8))::bit(32)::bigint)%1000000)::text,6,'0') where order_id=p_id;
  insert into public.order_events(order_id,actor_id,status,note) values(p_id,auth.uid(),'picked_up','Delivery code reset by admin');
 else raise exception 'Unknown admin action'; end case;
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.admin_action(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.admin_action(text,uuid,jsonb) to authenticated;

commit;
