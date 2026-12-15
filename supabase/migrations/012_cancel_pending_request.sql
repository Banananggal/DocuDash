-- =============================================================================
-- DocuDash | 012_cancel_pending_request.sql
-- Allows residents to cancel their own document requests ONLY while status is
-- still 'pending' (Submitted) and payment has not been verified.
-- Adds:
--   1. public.cancel_pending_request(p_request_id uuid) -> jsonb RPC
--   2. Storage delete policy update so residents can clean up files belonging to
--      their just-cancelled pending request when using direct Supabase fallback.
-- Safe to run multiple times (idempotent).
-- =============================================================================

begin;

create or replace function public.cancel_pending_request(
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := (select auth.uid());
  v_req        public.requests%rowtype;
  v_doc_name   text;
  v_paths      text[];
begin
  if v_uid is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  select *
  into v_req
  from public.requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Document request not found'
      using errcode = 'P0002';
  end if;

  if v_req.resident_id is distinct from v_uid then
    raise exception 'You can only cancel your own document requests'
      using errcode = '42501';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Only submitted requests that have not entered review yet can be cancelled'
      using errcode = '22023';
  end if;

  if v_req.payment_status = 'verified' then
    raise exception 'This request already has a verified payment and cannot be cancelled online'
      using errcode = '22023';
  end if;

  select array_agg(distinct path)
  into v_paths
  from (
    select ra.storage_path as path
    from public.request_attachments ra
    where ra.request_id = p_request_id
      and ra.storage_path is not null
      and btrim(ra.storage_path) <> ''
    union all
    select v_req.payment_proof_path as path
    where v_req.payment_proof_path is not null
      and btrim(v_req.payment_proof_path) <> ''
  ) collected;

  select d.name
  into v_doc_name
  from public.document_types d
  where d.id = v_req.document_type_id;

  insert into public.audit_logs (actor_id, barangay_id, action, request_id, metadata)
  values (
    v_uid,
    v_req.barangay_id,
    'request_cancelled',
    p_request_id,
    jsonb_strip_nulls(jsonb_build_object(
      'barangay_id', v_req.barangay_id,
      'document_type_id', v_req.document_type_id,
      'document_type_name', v_doc_name,
      'previous_status', 'pending',
      'deleted_attachments_count', coalesce(array_length(v_paths, 1), 0)
    ))
  );

  -- Cascades request_attachments and triggers slot release if any legacy slot was linked.
  delete from public.requests
  where id = p_request_id;

  return jsonb_build_object(
    'ok', true,
    'request_id', p_request_id,
    'deleted_paths', to_jsonb(coalesce(v_paths, array[]::text[]))
  );
end;
$$;

comment on function public.cancel_pending_request(uuid) is
  'Cancels a resident''s own pending document request, records an audit event, and returns Storage paths to clean up.';

revoke all on function public.cancel_pending_request(uuid) from public, anon;
grant execute on function public.cancel_pending_request(uuid) to authenticated, service_role;

-- Allow residents to remove Storage files from their own pending requests OR
-- requests they just cancelled (where the request row no longer exists).
drop policy if exists requirements_resident_delete on storage.objects;
create policy requirements_resident_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'requirements'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (
      exists (
        select 1
        from public.requests r
        where r.id::text = (storage.foldername(name))[2]
          and r.resident_id = (select auth.uid())
          and r.status = 'pending'
      )
      or not exists (
        select 1
        from public.requests r
        where r.id::text = (storage.foldername(name))[2]
      )
    )
  );

commit;
