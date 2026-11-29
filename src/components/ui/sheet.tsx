import type { ComponentProps } from 'react';
import { cn } from 'cn';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { DialogPortal } from './dialog';

export {
  Dialog as Sheet,
  DialogClose as SheetClose,
  DialogDescription as SheetDescription,
  DialogHeader as SheetHeader,
  DialogTitle as SheetTitle,
  DialogTrigger as SheetTrigger,
} from './dialog';

export function SheetContent({
  children,
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPortal>
      {/* The finance shell owns scrolling, so the backdrop needs no runtime scroll-lock styles. */}
      <div
        aria-hidden="true"
        data-slot="sheet-backdrop"
        className="pointer-events-auto fixed inset-0 z-50 bg-black/50 motion-safe:animate-in motion-safe:fade-in-0"
      />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        data-side="bottom"
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-xl border-t bg-background px-[max(1rem,env(safe-area-inset-left))] pt-6 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lg outline-none motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:slide-out-to-bottom motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:slide-in-from-bottom',
          className,
        )}
        {...props}
      >
        <div className="mx-auto grid w-full max-w-lg min-w-0 gap-4">{children}</div>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}
