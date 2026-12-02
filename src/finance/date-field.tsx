import { useState } from 'react';
import { ptBR } from 'date-fns/locale/pt-BR';
import { CalendarDays } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { FieldButton, FormField } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { dateKey } from './model';

const shortDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
const calendarDateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' });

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
  const [open, setOpen] = useState(false);
  const selected = new Date(`${value}T12:00:00`);
  return (
    <FormField id={id} label={label}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <FieldButton
            id={id}
            className="gap-1.5 tabular-nums"
            aria-labelledby={`${id}-label ${id}-value`}
            disabled={disabled}
          >
            <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
            <span id={`${id}-value`}>{shortDate.format(selected)}</span>
          </FieldButton>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-labelledby={`${id}-label`}
          className="w-auto max-w-[calc(100vw-1rem)] p-0"
          onOpenAutoFocus={(event) => {
            const selectedDay = (
              event.currentTarget as HTMLElement
            ).querySelector<HTMLButtonElement>('[data-selected-single="true"]');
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
            onSelect={(value) => {
              onChange(dateKey(value));
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </FormField>
  );
}
