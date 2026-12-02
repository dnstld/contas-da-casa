import { useContext, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleAlert } from 'lucide-react';
import { AuthContext } from '@/auth/context';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { isCallbackPath } from '@/lib/callbackRoute';
import { pwaSnapshot, repairStaticShell, subscribePwa } from './lifecycle';

export function PwaFeedback({
  hideReadiness = false,
  hideUnavailable = false,
}: {
  hideReadiness?: boolean;
  hideUnavailable?: boolean;
}) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const blocked =
    !!auth?.pending || auth?.status === 'initializing' || isCallbackPath(location.pathname);
  const state = useSyncExternalStore(subscribePwa, pwaSnapshot);
  const omitReadiness = hideUnavailable && state.readiness === 'unavailable';
  const showNotifications =
    (!hideReadiness && !omitReadiness) || state.waiting || state.repaired || state.recovery;
  return (
    <aside
      className={
        showNotifications ? 'mt-6 space-y-3 text-center text-sm text-muted-foreground' : 'sr-only'
      }
      aria-live="polite"
    >
      {!omitReadiness && (
        <p className={hideReadiness ? 'sr-only' : undefined} data-testid="offline-readiness">
          {state.readiness === 'ready'
            ? t(($) => $.pwa.ready)
            : state.readiness === 'prepared'
              ? t(($) => $.pwa.prepared)
              : state.readiness === 'preparing'
                ? t(($) => $.pwa.preparing)
                : t(($) => $.pwa.unavailable)}
        </p>
      )}
      {state.waiting && <p>{t(($) => $.pwa.waiting)}</p>}
      {state.repaired && <p>{t(($) => $.pwa.repaired)}</p>}
      {state.recovery && !state.repaired && (
        <Alert className="text-left">
          <CircleAlert aria-hidden="true" />
          <AlertDescription>
            <p>{t(($) => $.pwa.recovery)}</p>
            {!blocked && (
              <Button
                variant="outline"
                disabled={state.repairing}
                onClick={() => void repairStaticShell(blocked)}
              >
                {t(($) => $.pwa.repair)}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}
    </aside>
  );
}
