import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { Slot } from 'radix-ui';
import { Separator } from './separator';

function ItemGroup({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul role="list" data-slot="item-group" className={cn('flex flex-col', className)} {...props} />
  );
}

function ItemSeparator(props: ComponentProps<typeof Separator>) {
  return <Separator data-slot="item-separator" {...props} />;
}

const itemVariants = cva(
  'group/item flex items-center rounded-md border border-transparent text-start text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset',
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline: 'border-border',
        muted: 'bg-muted/50',
      },
      size: {
        default: 'gap-4 p-4',
        sm: 'gap-3 px-2 py-2',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Item({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: ComponentProps<'div'> & VariantProps<typeof itemVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : 'div';
  return (
    <Component
      data-slot="item"
      data-variant={variant}
      data-size={size}
      className={cn(itemVariants({ variant, size, className }))}
      {...props}
    />
  );
}

function ItemMedia({ className, ...props }: ComponentProps<'span'>) {
  return <span data-slot="item-media" className={cn('flex shrink-0', className)} {...props} />;
}

function ItemContent({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span data-slot="item-content" className={cn('flex min-w-0 flex-1 flex-col', className)} {...props} />
  );
}

function ItemTitle({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span data-slot="item-title" className={cn('leading-snug font-medium wrap-anywhere', className)} {...props} />
  );
}

function ItemDescription({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span data-slot="item-description" className={cn('wrap-anywhere text-muted-foreground', className)} {...props} />
  );
}

export { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle };
