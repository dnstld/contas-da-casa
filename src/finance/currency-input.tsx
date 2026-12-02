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
}: {
  id: string;
  label: string;
  currency: Currency;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const formatted = money(value, currency);
  return (
    <FormField id={id} label={label}>
      <div className="@container relative">
        <Input
          id={id}
          className="peer text-transparent caret-transparent selection:bg-sky-400/25 selection:text-transparent"
          inputMode="numeric"
          value={value ? String(value) : ''}
          disabled={disabled}
          onFocus={(event) => event.target.select()}
          onChange={(event) => onChange(Number(event.target.value.replace(/\D/g, '').slice(0, 12)))}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center px-3 text-base tabular-nums peer-disabled:opacity-50 md:text-sm"
        >
          <span className={formatted.length > 12 ? 'text-[min(1em,8cqi)]' : undefined}>
            {formatted}
          </span>
        </div>
      </div>
    </FormField>
  );
}
