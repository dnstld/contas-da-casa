import { useTranslation } from 'react-i18next';
import type { AuthMessage } from './errors';

export function Feedback({ message }: { message: AuthMessage | null }) {
  const { t } = useTranslation();
  return message ? (
    <p role="alert" className="text-sm leading-relaxed text-destructive">
      {t(($) => $.errors[message])}
    </p>
  ) : null;
}
