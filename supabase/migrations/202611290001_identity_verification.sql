create table if not exists public.identity_verifications (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    document_type text not null check (document_type in ('td_national_id', 'td_passport')),
    status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected')),
    document_front_path text,
    document_back_path text,
    liveness_paths text[] not null default '{}',
    document_last_four text check (document_last_four is null or document_last_four ~ '^[0-9A-Z]{4}$'),
    provider_status text not null default 'not_checked'
        check (provider_status in ('not_checked', 'passed', 'failed', 'unavailable')),
    provider_reference text,
    document_check_passed boolean,
    liveness_check_passed boolean,
    face_match_passed boolean,
    face_match_score numeric(5,4) check (face_match_score is null or face_match_score between 0 and 1),
    submitted_at timestamptz,
    reviewed_by uuid references auth.users(id) on delete set null,
    reviewed_at timestamptz,
    review_note text check (review_note is null or length(review_note) <= 1000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create unique index if not exists identity_verifications_one_draft_per_user
    on public.identity_verifications(user_id)
    where status = 'draft';

create unique index if not exists identity_verifications_one_submission_per_user
    on public.identity_verifications(user_id)
    where status = 'submitted';

create index if not exists identity_verifications_review_queue
    on public.identity_verifications(status, submitted_at desc);

alter table public.profiles
    add column if not exists identity_verified boolean not null default false;

create table if not exists public.identity_verification_audit (
    id bigint generated always as identity primary key,
    verification_id uuid not null references public.identity_verifications(id) on delete cascade,
    actor_id uuid references auth.users(id) on delete set null,
    event text not null check (event in ('draft_created', 'submitted', 'provider_result', 'approved', 'rejected')),
    detail jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

alter table public.identity_verifications enable row level security;
alter table public.identity_verification_audit enable row level security;

create or replace function public.identity_verification_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.profiles p
        where p.id = (select auth.uid())
          and p.role = 'admin'
          and p.active is true
    );
$$;

revoke all on function public.identity_verification_is_admin() from public;
grant execute on function public.identity_verification_is_admin() to authenticated, service_role;

drop policy if exists identity_verifications_read_own_or_admin on public.identity_verifications;
create policy identity_verifications_read_own_or_admin
    on public.identity_verifications
    for select to authenticated
    using (user_id = (select auth.uid()) or public.identity_verification_is_admin());

drop policy if exists identity_audit_read_admin on public.identity_verification_audit;
create policy identity_audit_read_admin
    on public.identity_verification_audit
    for select to authenticated
    using (public.identity_verification_is_admin());

revoke all on public.identity_verifications, public.identity_verification_audit from anon, authenticated;
grant select on public.identity_verifications, public.identity_verification_audit to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'famipay-identity-documents',
    'famipay-identity-documents',
    false,
    10485760,
    array['image/jpeg']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.identity_verification_can_upload(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_user uuid := (select auth.uid());
    v_parts text[] := string_to_array(object_name, '/');
    v_verification_id uuid;
begin
    if v_user is null or cardinality(v_parts) <> 3 or v_parts[1] <> v_user::text then
        return false;
    end if;
    begin
        v_verification_id := v_parts[2]::uuid;
    exception when invalid_text_representation then
        return false;
    end;
    return exists (
        select 1 from public.identity_verifications v
        where v.id = v_verification_id
          and v.user_id = v_user
          and v.status = 'draft'
          and v_parts[3] in ('front.jpg', 'back.jpg', 'face.jpg', 'blink.jpg', 'turn-left.jpg', 'turn-right.jpg')
    );
end;
$$;

revoke all on function public.identity_verification_can_upload(text) from public;
grant execute on function public.identity_verification_can_upload(text) to authenticated, service_role;

drop policy if exists identity_document_insert_owner_draft on storage.objects;
create policy identity_document_insert_owner_draft
    on storage.objects
    for insert to authenticated
    with check (
        bucket_id = 'famipay-identity-documents'
        and public.identity_verification_can_upload(name)
    );

drop policy if exists identity_document_insert_bucket_guard on storage.objects;
create policy identity_document_insert_bucket_guard
    on storage.objects
    as restrictive
    for insert to authenticated
    with check (
        bucket_id <> 'famipay-identity-documents'
        or public.identity_verification_can_upload(name)
    );

drop policy if exists identity_document_update_owner_draft on storage.objects;
create policy identity_document_update_owner_draft
    on storage.objects
    for update to authenticated
    using (
        bucket_id = 'famipay-identity-documents'
        and public.identity_verification_can_upload(name)
    )
    with check (
        bucket_id = 'famipay-identity-documents'
        and public.identity_verification_can_upload(name)
    );

drop policy if exists identity_document_update_bucket_guard on storage.objects;
create policy identity_document_update_bucket_guard
    on storage.objects
    as restrictive
    for update to authenticated
    using (
        bucket_id <> 'famipay-identity-documents'
        or public.identity_verification_can_upload(name)
    )
    with check (
        bucket_id <> 'famipay-identity-documents'
        or public.identity_verification_can_upload(name)
    );

drop policy if exists identity_document_read_owner on storage.objects;
create policy identity_document_read_owner
    on storage.objects
    for select to authenticated
    using (
        bucket_id = 'famipay-identity-documents'
        and split_part(name, '/', 1) = (select auth.uid())::text
    );

drop policy if exists identity_document_read_bucket_guard on storage.objects;
create policy identity_document_read_bucket_guard
    on storage.objects
    as restrictive
    for select to authenticated
    using (
        bucket_id <> 'famipay-identity-documents'
        or split_part(name, '/', 1) = (select auth.uid())::text
    );

drop policy if exists identity_document_delete_owner_draft on storage.objects;
create policy identity_document_delete_owner_draft
    on storage.objects
    for delete to authenticated
    using (
        bucket_id = 'famipay-identity-documents'
        and public.identity_verification_can_upload(name)
    );

drop policy if exists identity_document_delete_bucket_guard on storage.objects;
create policy identity_document_delete_bucket_guard
    on storage.objects
    as restrictive
    for delete to authenticated
    using (
        bucket_id <> 'famipay-identity-documents'
        or public.identity_verification_can_upload(name)
    );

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
    if p_document_type is null or p_document_type not in ('td_national_id', 'td_passport') then
        raise exception 'Unsupported Chad identity document.' using errcode = '22023';
    end if;
    if exists (
        select 1 from public.profiles
        where id = v_user and identity_verified is true
    ) then
        raise exception 'Identity is already verified.' using errcode = 'P0001';
    end if;
    if exists (
        select 1 from public.identity_verifications
        where user_id = v_user and status = 'submitted'
    ) then
        raise exception 'A verification is already awaiting review.' using errcode = 'P0001';
    end if;

    select id into v_id
    from public.identity_verifications
    where user_id = v_user and status = 'draft'
    order by created_at desc
    limit 1
    for update;

    if v_id is null then
        insert into public.identity_verifications (user_id, document_type)
        values (v_user, p_document_type)
        on conflict (user_id) where status = 'draft' do nothing
        returning id into v_id;
        if v_id is null then
            select id into v_id
            from public.identity_verifications
            where user_id = v_user and status = 'draft';
        else
            insert into public.identity_verification_audit (verification_id, actor_id, event)
            values (v_id, v_user, 'draft_created');
        end if;
    else
        update public.identity_verifications
        set document_type = p_document_type, updated_at = now()
        where id = v_id;
    end if;

    return jsonb_build_object('id', v_id, 'status', 'draft');
end;
$$;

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
       or p_document_last_four is null
       or p_document_last_four !~ '^[0-9A-Z]{4}$'
       or p_front_path is null
       or p_front_path <> v_user::text || '/' || p_verification_id::text || '/front.jpg'
       or p_back_path is null
       or p_back_path <> v_user::text || '/' || p_verification_id::text || '/back.jpg'
       or p_liveness_paths is null
       or p_liveness_paths <> array[
           v_user::text || '/' || p_verification_id::text || '/face.jpg',
           v_user::text || '/' || p_verification_id::text || '/blink.jpg',
           v_user::text || '/' || p_verification_id::text || '/turn-left.jpg',
           v_user::text || '/' || p_verification_id::text || '/turn-right.jpg'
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
    ) or not exists (
        select 1 from storage.objects
        where bucket_id = 'famipay-identity-documents' and name = p_back_path
    ) then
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

create or replace function public.identity_record_provider_result(
    p_verification_id uuid,
    p_reference text,
    p_document_passed boolean,
    p_liveness_passed boolean,
    p_face_match_passed boolean,
    p_face_match_score numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_row public.identity_verifications%rowtype;
    v_status text;
begin
    if (select auth.role()) <> 'service_role' then
        raise exception 'Service access required.' using errcode = '42501';
    end if;
    if p_verification_id is null
       or p_reference is null or length(trim(p_reference)) = 0 or length(p_reference) > 200
       or p_document_passed is null
       or p_liveness_passed is null
       or p_face_match_passed is null
       or p_face_match_score is null
       or p_face_match_score < 0 or p_face_match_score > 1 then
        raise exception 'Invalid provider result.' using errcode = '22023';
    end if;

    select * into v_row
    from public.identity_verifications
    where id = p_verification_id
    for update;
    if not found or v_row.status <> 'submitted' then
        raise exception 'Submitted verification not found.' using errcode = 'P0001';
    end if;
    v_status := case
        when p_document_passed and p_liveness_passed and p_face_match_passed then 'passed'
        else 'failed'
    end;
    update public.identity_verifications
    set provider_status = v_status,
        provider_reference = p_reference,
        document_check_passed = p_document_passed,
        liveness_check_passed = p_liveness_passed,
        face_match_passed = p_face_match_passed,
        face_match_score = p_face_match_score,
        updated_at = now()
    where id = p_verification_id;
    insert into public.identity_verification_audit (verification_id, event, detail)
    values (
        p_verification_id,
        'provider_result',
        jsonb_build_object('status', v_status, 'reference', p_reference)
    );

    return jsonb_build_object('provider_status', v_status);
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
    if p_decision = 'approved'
       and (
           v_row.provider_status <> 'passed'
           or v_row.document_check_passed is not true
           or v_row.liveness_check_passed is not true
           or v_row.face_match_passed is not true
       ) then
        raise exception 'Approval requires successful document, liveness and face-match checks.' using errcode = 'P0001';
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

revoke all on function public.identity_create_draft(text) from public;
revoke all on function public.identity_submit(uuid, text, text, text, text, text[]) from public;
revoke all on function public.identity_record_provider_result(uuid, text, boolean, boolean, boolean, numeric) from public;
revoke all on function public.identity_review(uuid, text, text) from public;
grant execute on function public.identity_create_draft(text) to authenticated;
grant execute on function public.identity_submit(uuid, text, text, text, text, text[]) to authenticated;
grant execute on function public.identity_record_provider_result(uuid, text, boolean, boolean, boolean, numeric) to service_role;
grant execute on function public.identity_review(uuid, text, text) to authenticated;

create or replace function public.identity_verification_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists identity_verification_updated_at on public.identity_verifications;
create trigger identity_verification_updated_at
    before update on public.identity_verifications
    for each row execute function public.identity_verification_touch_updated_at();
