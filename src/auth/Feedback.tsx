import { useTranslation } from 'react-i18next';
import { CircleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { AuthMessage } from './errors';

export function Feedback({ message }: { message: AuthMessage | null }) {
  const { t } = useTranslation();
  return message ? (
    <Alert variant="destructive" className="text-left">
      <CircleAlert aria-hidden="true" />
      <AlertDescription>{t(($) => $.errors[message])}</AlertDescription>
    </Alert>
  ) : null;
}
