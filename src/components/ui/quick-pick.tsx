import type { ComponentProps } from 'react';
import { Check } from 'lucide-react';
import { Button } from './button';

export function QuickPick({
  selected,
  children,
  ...props
}: Omit<ComponentProps<'button'>, 'type' | 'aria-pressed'> & { selected?: boolean }) {
  return (
    <Button
      {...props}
      type="button"
      variant={selected ? 'selected' : 'outline'}
      aria-pressed={selected}
    >
      {selected && <Check aria-hidden="true" data-quick-pick-check="" />}
      {children}
    </Button>
  );
}
