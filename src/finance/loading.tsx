import { Card, CardContent } from '@/components/ui/card';
import { LoadingStatus, Skeleton } from '@/components/ui/skeleton';
import type { View } from './model';

export function TotalsSkeleton() {
  return (
    <div className="mb-2 grid justify-items-start gap-2 border-b pb-4" aria-hidden="true">
      <Skeleton className="h-5 w-14" />
      <Skeleton className="h-9 w-32" />
      <Skeleton className="h-5 w-16" />
      <Skeleton className="h-7 w-24" />
    </div>
  );
}

export function FinanceLoading({ message, view }: { message: string; view: View }) {
  if (view === 'transactions') {
    return (
      <LoadingStatus message={message} className="space-y-1 py-3">
        <Skeleton className="h-5 w-20" />
        <div className="space-y-2">
          {[0, 1, 2].map((row) => (
            <Card key={row} className="py-0">
              <CardContent className="flex min-h-16 items-center gap-3 px-3 py-2.5">
                <Skeleton className="size-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-24 max-w-full" />
                  <Skeleton className="h-3 w-16 max-w-full" />
                </div>
                <Skeleton className="h-4 w-16 shrink-0" />
              </CardContent>
            </Card>
          ))}
        </div>
      </LoadingStatus>
    );
  }

  const isCategories = view === 'categories';
  return (
    <LoadingStatus
      message={message}
      className={isCategories ? 'grid grid-cols-2 gap-3' : 'space-y-4'}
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
