import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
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
      <LoadingStatus message={message} className="finance-scroll grid gap-3 md:grid-cols-2">
        {[0, 1, 2].map((index) => (
          <Card key={index} aria-hidden="true" className="gap-3 p-3 sm:p-4">
            <div className="flex items-start gap-3">
              <Skeleton className="size-9 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <Skeleton className="h-4 w-24 max-w-full" />
                <Skeleton className="h-3 w-8" />
              </div>
              <Skeleton className="size-8 shrink-0" />
            </div>
            <Skeleton className="ml-auto h-11 w-24" />
          </Card>
        ))}
      </LoadingStatus>
    );
  }

  if (view === 'categories') {
    return (
      <LoadingStatus message={message} className="finance-scroll grid gap-3 sm:grid-cols-2">
        {[0, 1].map((index) => (
          <Card key={index} aria-hidden="true" className="min-w-0 gap-3 p-3 sm:p-4">
            <CardHeader className="flex items-start gap-3 p-0">
              <Skeleton className="size-9 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <Skeleton className="h-5 w-28 max-w-full" />
                <Skeleton className="h-3 w-16 max-w-full" />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Skeleton className="h-7 w-24 max-w-full" />
            </CardContent>
            <CardFooter className="border-t p-0 pt-2">
              <Skeleton className="h-11 w-24" />
            </CardFooter>
          </Card>
        ))}
      </LoadingStatus>
    );
  }

  return (
    <LoadingStatus message={message} className="finance-scroll space-y-4">
      {[0, 1].map((card) => (
        <Card key={card}>
          <CardContent className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-24 max-w-full" />
              <Skeleton className="h-4 w-12 max-w-full" />
            </div>
            <Skeleton className="size-8 shrink-0" />
          </CardContent>
        </Card>
      ))}
    </LoadingStatus>
  );
}
