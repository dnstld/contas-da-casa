import type { ReactNode } from 'react';

export function Skeleton({ className }: { className?: string }) {
  return <div data-slot="skeleton" aria-hidden="true" className={className} />;
}

export function LoadingStatus({
  children,
  className,
  message,
}: {
  children: ReactNode;
  className?: string;
  message: string;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{message}</span>
      {children}
    </div>
  );
}
