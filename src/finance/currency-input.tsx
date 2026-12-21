import type { Ref } from 'react';
import { cn } from 'cn';
import { FieldError } from '@/components/ui/field';
import { FormField } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { money, type Currency } from './model';

export function CurrencyField({
  id,
  label,
  currency,
  value,
  onChange,
  disabled,
  size = 'default',
  error,
  inputRef,
}: {
  id: string;
  label: string;
  currency: Currency;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  size?: 'default' | 'lg';
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const formatted = money(value, currency);
  const large = size === 'lg';
  return (
    <FormField id={id} label={label}>
      <div className="@container relative">
        <Input
          ref={inputRef}
          id={id}
          className={cn(
            'peer text-transparent caret-transparent selection:bg-sky-400/25 selection:text-transparent',
            large && 'h-16 rounded-xl',
          )}
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          value={value ? String(value) : ''}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onFocus={(event) => event.target.select()}
          onChange={(event) => onChange(Number(event.target.value.replace(/\D/g, '').slice(0, 12)))}
        />
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 flex items-center tabular-nums peer-disabled:opacity-50',
            large ? 'px-4 text-3xl font-semibold' : 'px-3 text-base md:text-sm',
            large && !value && 'text-muted-foreground',
          )}
        >
          <span className={formatted.length > 12 ? 'text-[min(1em,8cqi)]' : undefined}>
            {formatted}
          </span>
        </div>
      </div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </FormField>
  );
}
