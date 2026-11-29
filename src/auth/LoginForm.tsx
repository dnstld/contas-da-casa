import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ContasMark } from '@/components/ContasMark';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { LoadingStatus, Skeleton } from '@/components/ui/skeleton';
import { PwaFeedback } from '@/pwa/PwaFeedback';
import { GoogleSignInButton } from './GoogleSignInButton';

function LoginLayout({ children }: { children: ReactNode }) {
  return (
    <main className="app-safe-area flex min-h-svh flex-col items-center justify-center bg-background">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 flex items-center justify-center gap-2 text-base font-medium">
          <ContasMark alt="" className="size-6 rounded-md" />
          Contas da casa
        </h1>
        <Card>{children}</Card>
        <PwaFeedback hideReadiness />
      </div>
    </main>
  );
}

export function LoginForm({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <LoginLayout>
      <CardHeader className="text-center">
        <h2 className="text-xl font-semibold">{t(($) => $.auth.loginTitle)}</h2>
        <CardDescription>{t(($) => $.auth.loginSubtitle)}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-center">
        <GoogleSignInButton />
        {children}
      </CardContent>
    </LoginLayout>
  );
}

export function LoginSkeleton({ message }: { message: string }) {
  return (
    <LoginLayout>
      <LoadingStatus message={message} className="grid gap-6 px-6">
        <div className="grid justify-items-center gap-2">
          <Skeleton className="h-7 w-44 max-w-full" />
          <Skeleton className="h-5 w-64 max-w-full" />
        </div>
        <Skeleton className="h-11 w-full" />
      </LoadingStatus>
    </LoginLayout>
  );
}
