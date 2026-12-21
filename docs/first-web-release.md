# First Spendspacey web release

## Contas integration

The Contas repository owns the existing wallet and finance schema. Its linked project and the existing Spendspacey deployment use the same Supabase project. The enrolled-user and disabled-signup boundary is recorded in the [hosted authentication acceptance](deploy-auth-shell-acceptance.md).

Read-only hosted metadata confirmed the current schema migration at `20260809120000`, membership and date-only transaction projections, member attribution fields, the currency immutability trigger, and the existing three-wallet limit. No finance or account rows were read for schema verification.

The application reads wallet membership scoped to the signed-in user and lets existing Contas policies authorize wallet and finance operations. The wallet member function supplies available names for transaction attribution. Only completed transactions count toward period totals. Reusable descriptions are scoped by wallet and category.

The [proposed web migration](../supabase/migrations/20261125120000_spendspacey_web_wallets.sql) adds dedicated web RPCs for wallet creation, deletion, member lookup, and transaction save. It uses the existing shared records, grants, policies, and integrity rules. The web client calls no native client RPCs. Keep the shared schema, membership bootstrap, RLS helpers, and attribution triggers when retiring native-only endpoints.

Web wallet creation writes to the existing wallets table and accepts a request ID for safe retries. Like Contas, Spendspacey allows permanent deletion only for the wallet's sole current member. The deletion RPC locks the wallet before checking membership and removes its transactions and the wallet in one transaction. Changes to shared records are visible in both apps.

Transaction saves use existing Contas policies and triggers. The web RPC checks the expected account and compares the saved payload on a retry. An edit keeps a current beneficiary if the field is untouched. When the recorded beneficiary has left the wallet, the web form asks the user to choose a current member or explicitly clear the beneficiary before saving.

The web browser suite uses synthetic API fixtures. The [rollback-only SQL tests](../supabase/tests/web_wallets.sql) write synthetic data and are for a disposable database. The migration adds four functions and grants for those functions. After the project owner has applied the reviewed migration, use this read-only query in production to verify all four functions and their grants.

```sql
with expected(signature) as (
  values
    ('public.create_web_wallet(uuid,text,text)'),
    ('public.list_web_wallet_members(uuid)'),
    ('public.delete_web_personal_wallet(uuid,uuid)'),
    ('public.save_web_transaction(uuid,uuid,uuid,boolean,jsonb)')
), resolved as (
  select signature, to_regprocedure(signature)::oid as function_oid
  from expected
)
select signature, function_oid is not null as installed,
  has_function_privilege('authenticated', function_oid, 'EXECUTE') as authenticated_execute,
  has_function_privilege('anon', function_oid, 'EXECUTE') as anon_execute
from resolved;
```

Expect `installed` and `authenticated_execute` to be true and `anon_execute` to be false on every row.

## Transaction deletion

The [transaction deletion migration](../supabase/migrations/20261221120000_web_delete_transaction.sql) adds `delete_web_transaction`. It is security invoker, so the existing Contas policies decide who may delete. It checks the expected account and wallet membership, deletes only a completed transaction in that wallet, reports a visible row it could not delete as `web_transaction_delete_denied`, and treats an already deleted transaction as success so a retry after a lost response is safe. The web form deletes from the edit sheet after a confirmation. Its [rollback-only SQL test](../supabase/tests/delete_web_transaction.sql) runs on a disposable database after the Contas and Spendspacey migrations. After the project owner applies the migration, add `('public.delete_web_transaction(uuid,uuid,uuid)')` to the verification query above and expect the same results.

## Release sequence

1. Complete the app checks and independent review.
2. Wait for the project owner to verify and apply the reviewed web migration. Confirm its new functions and grants through metadata.
3. Publish the approved main revision through the existing [Cloudflare Pages workflow](deployment.md).
4. Check the web production origin, worker, sign-in path, and asset delivery. Record the user's desktop and installed web app acceptance after deployment.

The brand mark can fall back to the existing cached app icon. The app uses system fonts, and the worker precaches the Google sign-in assets alongside executable chunks and styles. The finance client does not cache account or wallet responses for offline access.

Wallet access is rechecked immediately on reconnect and foregrounding. Visible sessions also check every 30 seconds, with a 10-second request deadline. The previous wallet is hidden during foreground and reconnect checks and stays hidden when a check fails or no longer grants access. Drafts remain in memory during temporary access errors and reopen after access is confirmed. A successful check that excludes the wallet clears its draft. Roster changes refresh beneficiary choices in open drafts.
