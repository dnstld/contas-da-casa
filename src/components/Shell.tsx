import type { ReactNode } from 'react';
import { PwaFeedback } from '@/pwa/PwaFeedback';

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="app-safe-area flex min-h-svh items-center justify-center bg-[radial-gradient(ellipse_at_top,#182d27_0%,transparent_60%)] px-4 py-8 sm:px-8">
      <main className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-xl shadow-black/25 sm:p-9">
        <div className="flex min-h-64 flex-col items-center justify-center gap-7 pb-5 text-center">
          {children}
        </div>
        <PwaFeedback />
      </main>
    </div>
  );
}
