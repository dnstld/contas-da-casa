import type { ComponentProps } from 'react';
import { Button } from './button';

export function QuickPick({
  selected,
  ...props
}: Omit<ComponentProps<'button'>, 'type' | 'aria-pressed'> & { selected?: boolean }) {
  return (
    <Button
      {...props}
      type="button"
      size="sm"
      variant={selected ? 'selected' : 'outline'}
      aria-pressed={selected}
    />
  );
}
