import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useContext } from 'react';
import { AuthContext } from './context';
import { authenticationAllowed } from '@/lib/deployment';

export function GoogleSignInButton() {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const pending = auth?.pending;
  return (
    <Button
      className="min-h-11 w-full gap-3 border border-[#8e918f] bg-[#131314] font-google text-[#e3e3e3] hover:bg-[#282829]"
      disabled={!auth || !authenticationAllowed() || !!pending}
      aria-busy={pending === 'signIn'}
      onClick={() => void auth?.signIn()}
    >
      <img src="/google-g.png" alt="" className="size-5 object-contain" />
      {pending === 'signIn' ? t(($) => $.auth.signingIn) : t(($) => $.auth.signIn)}
    </Button>
  );
}
