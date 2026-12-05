import { Card, CardContent } from '@/components/ui/card';
import { Item, ItemGroup, ItemSeparator } from '@/components/ui/item';
import { LoadingStatus, Skeleton } from '@/components/ui/skeleton';
import type { View } from './model';
import { OverviewLoading } from './overview';

export function FinanceLoading({ message, view }: { message: string; view: View }) {
  if (view === 'overview') return <OverviewLoading message={message} />;
  if (view === 'transactions') {
    return (
      <LoadingStatus message={message} className="finance-scroll space-y-1 pt-3">
        <Skeleton className="h-5 w-20" />
        <ItemGroup aria-hidden="true">
          {[0, 1, 2].map((row) => (
            <li key={row}>
              {row > 0 && <ItemSeparator />}
              <Item size="sm">
                <Skeleton className="size-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1">
                  <Skeleton className="h-4 w-24 max-w-full" />
                  <Skeleton className="h-3 w-16 max-w-full" />
                </div>
                <Skeleton className="h-4 w-16 shrink-0" />
              </Item>
            </li>
          ))}
        </ItemGroup>
      </LoadingStatus>
    );
  }

  if (view === 'wallets') {
    return (
      <LoadingStatus message={message} className="shrink-0 rounded-xl border bg-card">
        <ItemGroup aria-hidden="true">
          {[0, 1, 2].map((row) => (
            <li key={row}>
              {row > 0 && <ItemSeparator />}
              <Item className="min-h-15 gap-3 px-3 py-2 sm:px-4">
                <Skeleton className="hidden size-5 shrink-0 sm:block" />
                <div className="min-w-0 flex-1 space-y-1">
                  <Skeleton className="h-4 w-24 max-w-full" />
                  <Skeleton className="h-3 w-8" />
                </div>
                <Skeleton className="size-8 shrink-0" />
              </Item>
            </li>
          ))}
        </ItemGroup>
      </LoadingStatus>
    );
  }

  const isCategories = view === 'categories';
  return (
    <LoadingStatus
      message={message}
      className={`finance-scroll ${isCategories ? 'grid grid-cols-2 gap-3' : 'space-y-4'}`}
    >
      {[0, 1].map((card) => (
        <Card key={card} className={isCategories ? 'min-w-0 py-4' : undefined}>
          <CardContent className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-24 max-w-full" />
              <Skeleton className="h-4 w-12 max-w-full" />
            </div>
            {!isCategories && <Skeleton className="size-8 shrink-0" />}
          </CardContent>
        </Card>
      ))}
    </LoadingStatus>
  );
}
