import type { SupabaseClient } from '@supabase/supabase-js';
import { safeAvatarUrl } from '@/lib/avatarUrl';
import type { CashFlowEntry, Category, CategoryItem, Member, Transaction, Wallet } from './model';

type Result<T> = { data: T | null; error: unknown };

export function checked<T>({ data, error }: Result<T>): T {
  if (error || data === null) throw error || new Error('O serviço não devolveu o registro.');
  return data;
}

const pageSize = 500;
const categoryColumns = 'id,name,type,archived_at';
const itemColumns = 'id,category_id,name,default_amount_cents,recurrence,next_due_on,archived_at';
async function allRows<T>(page: (from: number, to: number) => PromiseLike<Result<T[]>>) {
  const rows: T[] = [];
  for (let start = 0; ; start += pageSize) {
    const batch = checked(await page(start, start + pageSize - 1));
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
}

export async function readWallets(client: SupabaseClient, userId: string, signal: AbortSignal) {
  const rows = await allRows((from, to) =>
    client
      .from('wallet_members')
      .select('wallet_id, wallets!inner(id,name,currency,created_by,wallet_members(user_id))')
      .eq('user_id', userId)
      .order('joined_at')
      .order('wallet_id')
      .range(from, to)
      .abortSignal(signal)
      .returns<
        {
          wallets: Omit<Wallet, 'memberIds'> & { wallet_members: { user_id: string }[] };
        }[]
      >(),
  );
  return rows.map(({ wallets: { wallet_members, ...wallet } }) => ({
    ...wallet,
    memberIds: wallet_members.map(({ user_id }) => user_id).sort(),
  }));
}

export async function readWalletMembers(
  client: SupabaseClient,
  walletId: string,
  signal: AbortSignal,
) {
  const { data, error } = await client
    .rpc('list_web_wallet_members', { p_wallet_id: walletId })
    .abortSignal(signal);
  if (error || !Array.isArray(data)) throw error || new Error('Participantes indisponíveis.');
  return (data as Member[]).map((member) => ({
    ...member,
    avatar_url: safeAvatarUrl(member.avatar_url),
  }));
}

export function readWalletData(client: SupabaseClient, walletId: string, signal: AbortSignal) {
  return Promise.all([
    allRows((from, to) =>
      client
        .from('categories')
        .select(categoryColumns)
        .eq('wallet_id', walletId)
        .order('id')
        .range(from, to)
        .abortSignal(signal)
        .returns<Category[]>(),
    ),
    allRows((from, to) =>
      client
        .from('category_items')
        .select(itemColumns)
        .eq('wallet_id', walletId)
        .order('id')
        .range(from, to)
        .abortSignal(signal)
        .returns<CategoryItem[]>(),
    ),
    readWalletMembers(client, walletId, signal),
    completedTransactions(client, walletId, 'occurred_at')
      .order('occurred_at')
      .limit(1)
      .abortSignal(signal)
      .returns<{ occurred_at: string }[]>()
      .then(checked),
  ]).then(([categories, items, members, earliest]) => ({
    categories,
    items,
    members,
    firstYear: Number(earliest[0]?.occurred_at.slice(0, 4)) || new Date().getFullYear(),
  }));
}

export async function readItemUsage(client: SupabaseClient, walletId: string, signal: AbortSignal) {
  const rows = await allRows((from, to) =>
    client
      .from('transactions')
      .select('category_item_id')
      .eq('wallet_id', walletId)
      .not('category_item_id', 'is', null)
      .order('id')
      .range(from, to)
      .abortSignal(signal)
      .returns<{ category_item_id: string }[]>(),
  );
  const counts = new Map<string, number>();
  for (const { category_item_id: id } of rows) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

export async function saveCategoryItem(
  client: SupabaseClient,
  walletId: string,
  categoryId: string,
  change: Partial<
    Pick<
      CategoryItem,
      'name' | 'default_amount_cents' | 'recurrence' | 'next_due_on' | 'archived_at'
    >
  >,
  signal: AbortSignal,
  id?: string,
) {
  const table = client.from('category_items');
  const write = id
    ? table.update(change).eq('wallet_id', walletId).eq('category_id', categoryId).eq('id', id)
    : table.insert({ ...change, wallet_id: walletId, category_id: categoryId });
  return checked(await write.select(itemColumns).abortSignal(signal).single<CategoryItem>());
}

export function saveCategory(
  client: SupabaseClient,
  walletId: string,
  change: Pick<Category, 'name' | 'type'> | Partial<Pick<Category, 'name' | 'archived_at'>>,
  signal: AbortSignal,
  id?: string,
) {
  const table = client.from('categories');
  const write = id
    ? table.update(change).eq('wallet_id', walletId).eq('id', id)
    : table.insert({ ...change, wallet_id: walletId });
  return write.select(categoryColumns).abortSignal(signal).single<Category>().then(checked);
}

const transactionColumns =
  'id,category_id,category_item_id,description,occurred_at,amount_cents,created_by,on_behalf_of,updated_by';

function completedTransactions(client: SupabaseClient, walletId: string, columns: string) {
  return client
    .from('transactions')
    .select(columns)
    .eq('wallet_id', walletId)
    .eq('status', 'completed');
}

export function readCashFlowHistory(client: SupabaseClient, walletId: string, signal: AbortSignal) {
  return allRows((from, to) =>
    completedTransactions(client, walletId, 'occurred_at,category_id,amount_cents')
      .order('id')
      .range(from, to)
      .abortSignal(signal)
      .returns<CashFlowEntry[]>(),
  );
}

export function readTransactions(
  client: SupabaseClient,
  walletId: string,
  range: { start: string; end: string },
  signal: AbortSignal,
) {
  return allRows((from, to) =>
    completedTransactions(client, walletId, transactionColumns)
      .gte('occurred_at', range.start)
      .lt('occurred_at', range.end)
      .order('occurred_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to)
      .abortSignal(signal)
      .returns<Transaction[]>(),
  );
}

export function readDuplicates(
  client: SupabaseClient,
  walletId: string,
  categoryId: string,
  day: string,
  amount: number,
  signal: AbortSignal,
) {
  return completedTransactions(client, walletId, transactionColumns)
    .eq('category_id', categoryId)
    .eq('occurred_at', day)
    .eq('amount_cents', amount)
    .order('created_at', { ascending: false })
    .abortSignal(signal)
    .returns<Transaction[]>()
    .then(checked);
}
