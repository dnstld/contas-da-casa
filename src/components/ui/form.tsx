import type { ComponentProps, ReactNode } from 'react';
import { cn } from 'cn';
import { Field, FieldLabel } from './field';
import { Input, inputClassName } from './input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

type LabeledField = { id: string; label: string };

export function Form({ className, ...props }: ComponentProps<'form'>) {
  return <form className={cn('flex min-w-0 flex-col gap-4', className)} {...props} />;
}

export function FormField({ id, label, children }: LabeledField & { children: ReactNode }) {
  return (
    <Field className="min-w-0">
      <FieldLabel id={`${id}-label`} htmlFor={id}>
        {label}
      </FieldLabel>
      {children}
    </Field>
  );
}

export function TextField({
  id,
  label,
  ...props
}: LabeledField & Omit<ComponentProps<typeof Input>, 'id'>) {
  return (
    <FormField id={id} label={label}>
      <Input id={id} {...props} />
    </FormField>
  );
}

export function SelectField<Value extends string>({
  id,
  label,
  value,
  options,
  onChange,
  disabled,
}: LabeledField & {
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
  disabled?: boolean;
}) {
  return (
    <FormField id={id} label={label}>
      <Select value={value} onValueChange={(value) => onChange(value as Value)} disabled={disabled}>
        <SelectTrigger id={id} size="field">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}

export function FieldButton({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(inputClassName, 'flex items-center gap-2 text-left', className)}
      {...props}
    />
  );
}
