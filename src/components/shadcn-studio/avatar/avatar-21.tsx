import type { ReactNode } from 'react';
import { Avatar, AvatarFallback, AvatarGroup, AvatarImage } from '@/components/ui/avatar';

type AvatarEntry = {
  id: string;
  name: string;
  src?: string;
  fallback: string;
};

export default function AvatarGroupIndicator({
  avatars,
  children,
}: {
  avatars: AvatarEntry[];
  children: ReactNode;
}) {
  return (
    <div className="flex w-fit max-w-full flex-wrap items-center justify-center rounded-full border bg-background p-1 shadow-sm">
      {avatars.length > 0 && (
        <AvatarGroup className="-space-x-1">
          {avatars.map(({ id, name, src, fallback }) => (
            <Avatar key={id} size="sm" title={name}>
              {src && <AvatarImage src={src} alt={name} referrerPolicy="no-referrer" />}
              <AvatarFallback role="img" aria-label={name}>
                {fallback}
              </AvatarFallback>
            </Avatar>
          ))}
        </AvatarGroup>
      )}
      <p className="px-2 text-xs text-muted-foreground">{children}</p>
    </div>
  );
}
