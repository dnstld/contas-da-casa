import { lazy, Suspense, type ComponentProps } from 'react';
import { Shell } from '@/components/Shell';
import { viewLabels } from '@/finance/model';
import { PwaFeedback } from '@/pwa/PwaFeedback';
import { useTranslation } from 'react-i18next';
import { CircleAlert, LogOut, UserRound } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingStatus, Skeleton } from '@/components/ui/skeleton';
import { isCurrentAuthGeneration } from './generation';
import { useAuth } from './context';
import { Feedback } from './Feedback';
import { LoginForm, LoginSkeleton } from './LoginForm';
import { authenticationAllowed } from '@/lib/deployment';
import { useCurrentProfile } from '@/profile/useCurrentProfile';

const FinanceWorkspace = lazy(() =>
  import('@/finance/workspace').then(({ FinanceWorkspace }) => ({ default: FinanceWorkspace })),
);

function Workspace(props: ComponentProps<typeof FinanceWorkspace>) {
  const { t } = useTranslation();
  return (
    <Suspense fallback={<LoginSkeleton message={t(($) => $.auth.loading)} />}>
      <FinanceWorkspace {...props} />
    </Suspense>
  );
}

export function AuthScreen() {
  const { t } = useTranslation();
  const { status, session, generation, client, message, pending, retry, signIn, signOut } =
    useAuth();
  const user = session?.user;
  const { state: currentProfile, retry: retryProfile } = useCurrentProfile({
    client,
    ownerId: user?.id ?? null,
    generation,
    enabled: status === 'ready' && pending !== 'signOut',
  });
  if (!user && status === 'initializing')
    return <LoginSkeleton message={t(($) => $.auth.loading)} />;
  if (!user && status === 'error')
    return (
      <Shell>
        <Feedback message={message} />
        <Button onClick={retry}>{t(($) => $.common.retry)}</Button>
      </Shell>
    );
  const profile = currentProfile.profile;
  const loadingProfile = currentProfile.status === 'loading' && !profile;
  const name = profile?.displayName?.trim() || t(($) => $.profile.unknownName);
  const initials = profile?.displayName?.trim()
    ? profile.displayName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase()
    : '?';
  if (user)
    return (
      <Workspace
        client={client}
        userId={user.id}
        profile={profile}
        key={`${user.id}:${generation}`}
        connected={status === 'ready' && pending !== 'signOut'}
        accountIsCurrent={() => isCurrentAuthGeneration(client, generation)}
        account={
          <div className="flex min-h-0 flex-col gap-4">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <h1 className="text-2xl font-bold">{viewLabels.account}</h1>
              <Button
                className="min-h-11"
                variant="outline"
                disabled={!!pending}
                aria-busy={pending === 'signOut'}
                onClick={() => void signOut()}
              >
                <LogOut aria-hidden="true" />
                {pending === 'signOut' ? t(($) => $.auth.signingOut) : t(($) => $.auth.signOut)}
              </Button>
            </div>
            <div className="finance-scroll space-y-3">
              {message && (
                <div className="space-y-3">
                  <Feedback message={message} />
                  {message === 'offlineSignOut' && (
                    <Button
                      variant="outline"
                      className="h-auto min-h-11 max-w-full whitespace-normal"
                      onClick={() => void signOut(true)}
                    >
                      {t(($) => $.common.connectionRetry)}
                    </Button>
                  )}
                </div>
              )}
              <Card role="region" aria-label={t(($) => $.profile.card)} className="min-w-0 py-0">
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-center gap-4">
                    {profile && (
                      <Avatar className="size-14">
                        <AvatarImage
                          className="object-cover"
                          src={profile.avatarUrl ?? undefined}
                          alt={t(($) => $.profile.avatar, { name })}
                          referrerPolicy="no-referrer"
                        />
                        <AvatarFallback
                          className="font-semibold"
                          role="img"
                          aria-label={t(($) => $.profile.avatarFallback)}
                        >
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    {loadingProfile && <Skeleton className="size-14 shrink-0 rounded-full" />}
                    {!profile && !loadingProfile && (
                      <div className="grid size-14 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                        <UserRound aria-hidden="true" className="size-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5 wrap-anywhere">
                      {profile && <h2 className="text-lg font-semibold leading-snug">{name}</h2>}
                      {loadingProfile && (
                        <LoadingStatus message={t(($) => $.profile.loading)}>
                          <Skeleton className="h-5 w-32 max-w-full" />
                        </LoadingStatus>
                      )}
                      <p className="text-sm text-muted-foreground">
                        {user.email || t(($) => $.auth.unknownEmail)}
                      </p>
                    </div>
                  </div>
                  {currentProfile.status === 'missing' && (
                    <p role="status" className="text-sm text-muted-foreground">
                      {t(($) => $.profile.missing)}
                    </p>
                  )}
                  {(currentProfile.status === 'error' || currentProfile.status === 'offline') && (
                    <Alert
                      variant={currentProfile.status === 'error' ? 'destructive' : 'default'}
                      className="text-left"
                    >
                      <CircleAlert aria-hidden="true" />
                      <AlertDescription>
                        <p>
                          {t(($) =>
                            currentProfile.status === 'offline'
                              ? $.profile.offline
                              : $.profile.error,
                          )}
                        </p>
                        <Button
                          variant="outline"
                          className="mt-1 h-auto min-h-11 max-w-full whitespace-normal"
                          onClick={retryProfile}
                        >
                          {t(($) => $.profile.retry)}
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}
                  {currentProfile.status === 'stale' && (
                    <p role="status" className="text-sm text-muted-foreground">
                      {t(($) => $.profile.stale)}
                    </p>
                  )}
                </CardContent>
              </Card>
              <PwaFeedback hideUnavailable />
            </div>
          </div>
        }
      />
    );
  return (
    <LoginForm>
      {message === 'offlineSignIn' && (
        <Button variant="outline" onClick={() => void signIn(true)}>
          {t(($) => $.common.connectionRetry)}
        </Button>
      )}
      <Feedback message={authenticationAllowed() ? message : 'previewAuthentication'} />
    </LoginForm>
  );
}
