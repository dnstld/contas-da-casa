begin;

-- Delete one completed transaction under the existing Contas policies.
create function public.delete_web_transaction(
  p_expected_actor uuid,
  p_transaction_id uuid,
  p_wallet_id uuid
)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or actor is distinct from p_expected_actor then
    raise exception 'web_transaction_actor_changed' using errcode = '42501';
  end if;
  if p_transaction_id is null or p_wallet_id is null then
    raise exception 'web_transaction_delete_invalid' using errcode = '22023';
  end if;
  if not public.is_wallet_member(p_wallet_id) then
    raise exception 'web_transaction_unavailable' using errcode = '42501';
  end if;

  delete from public.transactions t
    where t.id = p_transaction_id and t.wallet_id = p_wallet_id and t.status = 'completed';
  if found then
    return p_transaction_id;
  end if;

  -- A visible row that was not deleted is one the Contas policies keep from this caller.
  if exists (
    select 1 from public.transactions t
    where t.id = p_transaction_id and t.wallet_id = p_wallet_id
  ) then
    raise exception 'web_transaction_delete_denied' using errcode = '42501';
  end if;

  -- A retry after a lost response finds the transaction already deleted.
  return p_transaction_id;
end;
$$;

revoke execute on function public.delete_web_transaction(uuid, uuid, uuid)
  from public, anon, service_role;
grant execute on function public.delete_web_transaction(uuid, uuid, uuid)
  to authenticated;

commit;
