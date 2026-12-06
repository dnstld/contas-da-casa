begin;

-- Members may still leave and edit wallet settings in Contas.
revoke update on public.wallets from public, anon, authenticated;
revoke update (created_by) on public.wallets from public, anon, authenticated;
grant update (id, name, currency, show_revenue, created_at, updated_at)
  on public.wallets to authenticated;

alter policy wallet_members_delete_self_or_member on public.wallet_members
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.wallets w
      where w.id = wallet_members.wallet_id and w.created_by = (select auth.uid())
    )
  );

-- Serialize writes by or for a member with removal of that membership.
create or replace function public.tg_transactions_validate_on_behalf_of()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is not null then
    perform 1 from public.wallet_members m
      where m.wallet_id = new.wallet_id and m.user_id = actor
      for key share;
    if not found then
      raise exception 'web_wallet_membership_required' using errcode = '42501';
    end if;
  end if;

  if new.on_behalf_of = new.created_by then
    new.on_behalf_of := null;
  end if;
  if new.on_behalf_of is not null then
    perform 1 from public.wallet_members m
      where m.wallet_id = new.wallet_id and m.user_id = new.on_behalf_of
      for key share;
    if not found then
      raise exception 'on_behalf_of must be a member of the wallet';
    end if;
  end if;
  return new;
end;
$$;

create schema spendspacey_private;
grant usage on schema spendspacey_private to authenticated;

create function spendspacey_private.remove_wallet_member(
  p_wallet_id uuid, p_member_id uuid, p_expected_actor uuid, p_delete_transactions boolean
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or caller is distinct from p_expected_actor or caller = p_member_id then
    raise exception 'web_wallet_member_removal_denied' using errcode = '42501';
  end if;
  if p_member_id is null or p_delete_transactions is null then
    raise exception 'web_wallet_member_removal_invalid' using errcode = '22023';
  end if;

  -- Serialize owner removals and check ownership against the locked wallet.
  perform 1 from public.wallets w
    where w.id = p_wallet_id and w.created_by = caller
    for no key update;
  if not found then
    raise exception 'web_wallet_member_removal_denied' using errcode = '42501';
  end if;
  perform 1 from public.wallet_members m
    where m.wallet_id = p_wallet_id and m.user_id = caller
    for key share;
  if not found then
    raise exception 'web_wallet_member_removal_denied' using errcode = '42501';
  end if;

  delete from public.wallet_members where wallet_id = p_wallet_id and user_id = p_member_id;
  -- A retry after successful removal must not delete previously kept records.
  if found and p_delete_transactions then
    delete from public.transactions t
      where t.wallet_id = p_wallet_id
        and (t.on_behalf_of = p_member_id or (t.on_behalf_of is null and t.created_by = p_member_id));
  end if;
  return p_member_id;
end;
$$;

create function public.remove_web_wallet_member(
  p_wallet_id uuid, p_member_id uuid, p_expected_actor uuid, p_delete_transactions boolean
)
returns uuid
language sql security invoker set search_path = ''
as $$
  select spendspacey_private.remove_wallet_member(
    p_wallet_id, p_member_id, p_expected_actor, p_delete_transactions
  );
$$;

revoke execute on function spendspacey_private.remove_wallet_member(uuid, uuid, uuid, boolean)
  from public, anon, service_role;
revoke execute on function public.remove_web_wallet_member(uuid, uuid, uuid, boolean)
  from public, anon, service_role;
grant execute on function spendspacey_private.remove_wallet_member(uuid, uuid, uuid, boolean)
  to authenticated;
grant execute on function public.remove_web_wallet_member(uuid, uuid, uuid, boolean)
  to authenticated;

commit;
