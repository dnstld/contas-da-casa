-- Run after the Contas and Spendspacey migrations on a disposable database.
begin;

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'owner@example.test'),
  ('10000000-0000-4000-8000-000000000002', 'member@example.test');

insert into public.wallets (id, name, created_by) values
  ('20000000-0000-4000-8000-000000000001', 'Shared', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', 'Other', '10000000-0000-4000-8000-000000000002');

insert into public.wallet_members (wallet_id, user_id) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');

insert into public.categories (id, wallet_id, name, type) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Food', 'expense'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'Food', 'expense');

insert into public.transactions
  (wallet_id, category_id, description, amount_cents, occurred_at, created_by, on_behalf_of, status)
values
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'member',
   100, '2026-12-01', '10000000-0000-4000-8000-000000000002', null, 'scheduled'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'for member',
   100, '2026-12-01', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'completed'),
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'for owner',
   100, '2026-12-01', '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'completed'),
  ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'other wallet',
   100, '2026-12-01', '10000000-0000-4000-8000-000000000002', null, 'completed');

do $$
begin
  if has_function_privilege('anon', 'public.remove_web_wallet_member(uuid,uuid,uuid,boolean)', 'EXECUTE')
    or has_column_privilege('authenticated', 'public.wallets', 'created_by', 'UPDATE') then
    raise exception 'Unexpected wallet ownership or RPC privileges';
  end if;
end
$$;

set local role authenticated;
do $$
declare
  owner_id constant uuid := '10000000-0000-4000-8000-000000000001';
  member_id constant uuid := '10000000-0000-4000-8000-000000000002';
  wallet constant uuid := '20000000-0000-4000-8000-000000000001';
begin
  perform set_config('request.jwt.claim.sub', member_id::text, true);
  begin
    perform public.remove_web_wallet_member(wallet, owner_id, member_id, true);
    raise exception 'Non-owner could remove another wallet member';
  exception when insufficient_privilege then null;
  end;
  delete from public.wallet_members where wallet_id = wallet and user_id = owner_id;
  if found then
    raise exception 'Non-owner could directly remove another wallet member';
  end if;

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  begin
    perform public.remove_web_wallet_member(wallet, owner_id, owner_id, true);
    raise exception 'Owner could remove themselves through the RPC';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.remove_web_wallet_member(wallet, member_id, member_id, true);
    raise exception 'RPC accepted the wrong actor';
  exception when insufficient_privilege then null;
  end;
  perform public.remove_web_wallet_member(wallet, member_id, owner_id, false);
  perform public.remove_web_wallet_member(wallet, member_id, owner_id, true);
  if (select count(*) from public.transactions where wallet_id = wallet) <> 3 then
    raise exception 'Keep or retry deleted wallet transactions';
  end if;
  if (select count(*) from public.list_web_wallet_members(wallet)) <> 1 then
    raise exception 'Keep did not remove the membership';
  end if;

  perform set_config('request.jwt.claim.sub', member_id::text, true);
  if public.is_wallet_member(wallet) or exists (select 1 from public.transactions where wallet_id = wallet) then
    raise exception 'Removed member retained access to wallet transactions';
  end if;
end
$$;

reset role;
insert into public.wallet_members (wallet_id, user_id) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select public.remove_web_wallet_member(
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  auth.uid(),
  true
);
reset role;

do $$
begin
  if exists (select 1 from public.transactions where description in ('member', 'for member'))
    or (select count(*) from public.transactions where description in ('for owner', 'other wallet')) <> 2
    or exists (
      select 1 from public.wallet_members
      where wallet_id = '20000000-0000-4000-8000-000000000001'
        and user_id = '10000000-0000-4000-8000-000000000002'
    ) then
    raise exception 'Delete did not remove the membership and only its attributed transactions';
  end if;
end
$$;

rollback;
