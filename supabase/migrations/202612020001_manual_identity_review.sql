create or replace function public.identity_submit(
    p_verification_id uuid,
    p_document_type text,
    p_document_last_four text,
    p_front_path text,
    p_back_path text,
    p_liveness_paths text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user uuid := (select auth.uid());
    v_row public.identity_verifications%rowtype;
    v_path text;
begin
    if v_user is null then
        raise exception 'Authentication required.' using errcode = '42501';
    end if;
    if p_verification_id is null
       or p_document_type is null
       or p_document_type not in ('td_national_id', 'td_passport')
       or p_document_last_four is not null
       or p_front_path is null
       or p_front_path <> v_user::text || '/' || p_verification_id::text || '/front.jpg'
       or (p_document_type = 'td_national_id' and p_back_path is distinct from v_user::text || '/' || p_verification_id::text || '/back.jpg')
       or (p_document_type = 'td_passport' and p_back_path is not null)
       or p_liveness_paths is null
       or p_liveness_paths <> array[
           v_user::text || '/' || p_verification_id::text || '/face.jpg'
       ] then
        raise exception 'Verification submission is incomplete.' using errcode = '22023';
    end if;

    select * into v_row
    from public.identity_verifications
    where id = p_verification_id and user_id = v_user
    for update;
    if not found or v_row.status <> 'draft' then
        raise exception 'Verification draft is unavailable.' using errcode = 'P0001';
    end if;

    if not exists (
        select 1 from storage.objects
        where bucket_id = 'famipay-identity-documents' and name = p_front_path
    ) or (p_document_type = 'td_national_id' and not exists (
        select 1 from storage.objects
        where bucket_id = 'famipay-identity-documents' and name = p_back_path
    )) then
        raise exception 'Both document sides must be uploaded.' using errcode = 'P0001';
    end if;

    foreach v_path in array p_liveness_paths loop
        if v_path not in (
            v_user::text || '/' || p_verification_id::text || '/face.jpg',
            v_user::text || '/' || p_verification_id::text || '/blink.jpg',
            v_user::text || '/' || p_verification_id::text || '/turn-left.jpg',
            v_user::text || '/' || p_verification_id::text || '/turn-right.jpg'
        ) or not exists (
            select 1 from storage.objects
            where bucket_id = 'famipay-identity-documents' and name = v_path
        ) then
            raise exception 'Liveness capture evidence is incomplete.' using errcode = 'P0001';
        end if;
    end loop;

    update public.identity_verifications
    set document_type = p_document_type,
        document_last_four = p_document_last_four,
        document_front_path = p_front_path,
        document_back_path = p_back_path,
        liveness_paths = p_liveness_paths,
        status = 'submitted',
        provider_status = 'not_checked',
        submitted_at = now(),
        updated_at = now()
    where id = p_verification_id;

    insert into public.identity_verification_audit (verification_id, actor_id, event)
    values (p_verification_id, v_user, 'submitted');

    return jsonb_build_object('id', p_verification_id, 'status', 'submitted', 'provider_status', 'not_checked');
end;
$$;

create or replace function public.identity_review(
    p_verification_id uuid,
    p_decision text,
    p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user uuid := (select auth.uid());
    v_row public.identity_verifications%rowtype;
begin
    if v_user is null or not public.identity_verification_is_admin() then
        raise exception 'Reviewer access required.' using errcode = '42501';
    end if;
    if p_decision is null or p_decision not in ('approved', 'rejected')
       or (p_decision = 'rejected' and (p_note is null or length(trim(p_note)) = 0))
       or length(coalesce(p_note, '')) > 1000 then
        raise exception 'A valid review decision and rejection reason are required.' using errcode = '22023';
    end if;

    select * into v_row
    from public.identity_verifications
    where id = p_verification_id
    for update;
    if not found or v_row.status <> 'submitted' or v_row.user_id = v_user then
        raise exception 'Verification is not available for review.' using errcode = 'P0001';
    end if;
    if p_decision = 'approved' and (v_row.document_front_path is null or (v_row.document_type = 'td_national_id' and v_row.document_back_path is null) or cardinality(v_row.liveness_paths) < 1) then
        raise exception 'Required evidence missing.';
    end if;

    update public.identity_verifications
    set status = p_decision,
        review_note = nullif(trim(p_note), ''),
        reviewed_by = v_user,
        reviewed_at = now(),
        updated_at = now()
    where id = p_verification_id;
    if p_decision = 'approved' then
        update public.profiles
        set identity_verified = true
        where id = v_row.user_id;
    end if;

    insert into public.identity_verification_audit (verification_id, actor_id, event, detail)
    values (
        p_verification_id,
        v_user,
        p_decision,
        jsonb_build_object('note', nullif(trim(p_note), ''))
    );
    return jsonb_build_object('id', p_verification_id, 'status', p_decision);
end;
$$;

