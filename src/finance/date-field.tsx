import { useState, type ReactNode } from 'react';
import { subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { CalendarDays } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Field, FieldTitle } from '@/components/ui/field';
import { FieldButton, FormField } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { QuickPick } from '@/components/ui/quick-pick';
import { dateKey } from './model';

const shortDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
const calendarDateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' });

function CalendarPopover({
  labelledBy,
  value,
  onChange,
  children,
}: {
  labelledBy: string;
  value: string;
  onChange: (day: string) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const selected = new Date(`${value}T12:00:00`);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        aria-labelledby={labelledBy}
        className="w-auto max-w-[calc(100vw-1rem)] p-0"
        onOpenAutoFocus={(event) => {
          const selectedDay = (event.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(
            '[data-selected-single="true"]',
          );
          if (selectedDay) {
            event.preventDefault();
            selectedDay.focus();
          }
        }}
      >
        <Calendar
          mode="single"
          required
          locale={ptBR}
          labels={{
            labelNav: () => 'Navegação do calendário',
            labelPrevious: () => 'Mês anterior',
            labelNext: () => 'Próximo mês',
            labelDayButton: (date, modifiers) => {
              const label = calendarDateFormat.format(date);
              return `${modifiers.today ? 'Hoje, ' : ''}${label}${modifiers.selected ? ', selecionado' : ''}`;
            },
          }}
          selected={selected}
          defaultMonth={selected}
          showOutsideDays={false}
          className="p-2 [--cell-size:clamp(2rem,9vw,2.75rem)]"
          onSelect={(day) => {
            onChange(dateKey(day));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function DateField({
  id,
  label,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (day: string) => void;
  disabled?: boolean;
}) {
  return (
    <FormField id={id} label={label}>
      <CalendarPopover labelledBy={`${id}-label`} value={value} onChange={onChange}>
        <FieldButton
          id={id}
          className="gap-1.5 tabular-nums"
          aria-labelledby={`${id}-label ${id}-value`}
          disabled={disabled}
        >
          <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
          <span id={`${id}-value`}>{shortDate.format(new Date(`${value}T12:00:00`))}</span>
        </FieldButton>
      </CalendarPopover>
    </FormField>
  );
}

/** Today and yesterday are one tap away; any other day opens the calendar. */
export function QuickDateField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (day: string) => void;
}) {
  const today = dateKey(new Date());
  const yesterday = dateKey(subDays(new Date(), 1));
  const other = value !== today && value !== yesterday;
  return (
    <Field>
      <FieldTitle id={`${id}-label`}>{label}</FieldTitle>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${id}-label`}>
        <QuickPick selected={value === today} onClick={() => onChange(today)}>
          Hoje
        </QuickPick>
        <QuickPick selected={value === yesterday} onClick={() => onChange(yesterday)}>
          Ontem
        </QuickPick>
        <CalendarPopover labelledBy={`${id}-label`} value={value} onChange={onChange}>
          <QuickPick
            id={id}
            selected={other}
            className="tabular-nums"
            aria-label={
              other
                ? `Data, ${shortDate.format(new Date(`${value}T12:00:00`))}`
                : 'Escolher outra data'
            }
          >
            {!other && <CalendarDays aria-hidden="true" />}
            {other ? shortDate.format(new Date(`${value}T12:00:00`)) : 'Outra data'}
          </QuickPick>
        </CalendarPopover>
      </div>
    </Field>
  );
}
