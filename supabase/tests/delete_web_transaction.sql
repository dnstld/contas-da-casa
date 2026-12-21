-- Run after the Contas and Spendspacey migrations on a disposable database.
-- The test transaction rolls back all fixtures.
begin;

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'owner@example.test'),
  ('10000000-0000-4000-8000-000000000002', 'member@example.test'),
  ('10000000-0000-4000-8000-000000000003', 'outsider@example.test');

insert into public.wallets (id, name, created_by) values
  ('20000000-0000-4000-8000-000000000001', 'Shared', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', 'Other', '10000000-0000-4000-8000-000000000003');

insert into public.wallet_members (wallet_id, user_id) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');

insert into public.categories (id, wallet_id, name, type) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Food', 'expense'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'Food', 'expense');

insert into public.transactions
  (id, wallet_id, category_id, description, amount_cents, occurred_at, created_by, status)
values
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
   '30000000-0000-4000-8000-000000000001', 'by owner', 100, '2026-12-01',
   '10000000-0000-4000-8000-000000000001', 'completed'),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001',
   '30000000-0000-4000-8000-000000000001', 'scheduled', 100, '2026-12-01',
   '10000000-0000-4000-8000-000000000001', 'scheduled'),
  ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002',
   '30000000-0000-4000-8000-000000000002', 'other wallet', 100, '2026-12-01',
   '10000000-0000-4000-8000-000000000003', 'completed');

do $$
begin
  if has_function_privilege('anon', 'public.delete_web_transaction(uuid,uuid,uuid)', 'EXECUTE')
    or not has_function_privilege('authenticated', 'public.delete_web_transaction(uuid,uuid,uuid)', 'EXECUTE') then
    raise exception 'Unexpected transaction deletion privileges';
  end if;
end
$$;

set local role authenticated;
do $$
declare
  member_id constant uuid := '10000000-0000-4000-8000-000000000002';
  outsider_id constant uuid := '10000000-0000-4000-8000-000000000003';
  wallet constant uuid := '20000000-0000-4000-8000-000000000001';
  other_wallet constant uuid := '20000000-0000-4000-8000-000000000002';
  target constant uuid := '40000000-0000-4000-8000-000000000001';
  scheduled constant uuid := '40000000-0000-4000-8000-000000000002';
  foreign_row constant uuid := '40000000-0000-4000-8000-000000000003';
begin
  perform set_config('request.jwt.claim.sub', member_id::text, true);
  begin
    perform public.delete_web_transaction(outsider_id, target, wallet);
    raise exception 'Deletion accepted the wrong actor';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.delete_web_transaction(member_id, foreign_row, other_wallet);
    raise exception 'A non-member deleted another wallet''s transaction';
  exception when insufficient_privilege then null;
  end;
  -- A transaction from another wallet never matches; the final check confirms it stays.
  perform public.delete_web_transaction(member_id, foreign_row, wallet);
  begin
    perform public.delete_web_transaction(member_id, scheduled, wallet);
    raise exception 'A scheduled transaction was deletable';
  exception when insufficient_privilege then null;
  end;

  if public.delete_web_transaction(member_id, target, wallet) <> target
    or public.delete_web_transaction(member_id, target, wallet) <> target then
    raise exception 'Deletion or its retry did not return the transaction';
  end if;
  if exists (select 1 from public.transactions where id = target) then
    raise exception 'The transaction was not deleted';
  end if;
end
$$;
reset role;

do $$
begin
  if not exists (select 1 from public.transactions where id = '40000000-0000-4000-8000-000000000002')
    or not exists (select 1 from public.transactions where id = '40000000-0000-4000-8000-000000000003') then
    raise exception 'Deletion removed transactions it should have kept';
  end if;
end
$$;

rollback;
