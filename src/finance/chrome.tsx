import { ContasMark } from '@/components/ContasMark';
import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  LayoutDashboard,
  Menu,
  Plus,
  Shapes,
  UserRound,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  monthLabels,
  periodLabel,
  shortcuts,
  viewLabels,
  type Period,
  type View,
  type Wallet,
} from './model';

function PeriodPicker({
  period,
  onChange,
  firstYear,
}: {
  period: Period;
  onChange: (period: Period) => void;
  firstYear: number;
}) {
  const [open, setOpen] = useState(false);
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const years = Array.from(
    { length: currentYear - Math.min(firstYear, currentYear - 1) + 1 },
    (_, i) => currentYear - i,
  );
  function choose(value: Period) {
    onChange(value);
    setOpen(false);
  }
  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        if (value) setYear(typeof period === 'object' ? period.year : currentYear);
        setOpen(value);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          className="min-h-11 w-full min-w-0 justify-between has-[>svg]:px-2 sm:has-[>svg]:px-3"
          aria-label={`Selecionar período, ${periodLabel(period)}`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <CalendarDays aria-hidden="true" className="text-muted-foreground" />
            <span className="truncate">{periodLabel(period)}</span>
          </span>
          <ChevronDown aria-hidden="true" className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(20rem,calc(100vw-2rem))] space-y-4">
        <div className="grid grid-cols-2 gap-2" aria-label="Períodos rápidos">
          {(Object.keys(shortcuts) as (keyof typeof shortcuts)[]).map((shortcut) => (
            <Button
              key={shortcut}
              variant={period === shortcut ? 'default' : 'outline'}
              onClick={() => choose(shortcut)}
            >
              {shortcuts[shortcut]}
            </Button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
            <SelectTrigger aria-label="Ano">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {years.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => choose({ year })}>
            Ano todo
          </Button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {monthLabels.map((label, month) => (
            <Button
              key={label}
              variant={
                typeof period === 'object' && period.year === year && period.month === month
                  ? 'default'
                  : 'ghost'
              }
              onClick={() => choose({ year, month })}
            >
              {label}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function FinanceFilters({
  view,
  wallets,
  active,
  onWallet,
  period,
  onPeriod,
  firstYear,
}: {
  view: View;
  wallets: Wallet[];
  active?: Wallet;
  onWallet: (id: string) => void;
  period: Period;
  onPeriod: (period: Period) => void;
  firstYear: number;
}) {
  if (view === 'account' || (!active && view === 'wallets')) return null;
  return (
    <div className="finance-column shrink-0 pt-3">
      <Card
        role="group"
        aria-label="Filtros"
        className="grid items-center gap-1 p-1 has-[>[data-slot=separator]]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
      >
        {active && (
          <Select value={active.id} onValueChange={onWallet}>
            <SelectTrigger
              className="min-h-11 w-full min-w-0 border-transparent px-2 font-medium shadow-none hover:bg-accent focus-visible:border-ring sm:px-3 dark:bg-transparent dark:hover:bg-accent"
              aria-label="Carteira ativa"
            >
              <span className="flex min-w-0 items-center gap-2">
                <WalletIcon aria-hidden="true" />
                <span className="truncate">
                  <SelectValue />
                </span>
              </span>
            </SelectTrigger>
            <SelectContent position="popper">
              {wallets.map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {active && view !== 'wallets' && (
          <Separator orientation="vertical" className="data-[orientation=vertical]:h-6" />
        )}
        {view !== 'wallets' && (
          <PeriodPicker period={period} onChange={onPeriod} firstYear={firstYear} />
        )}
      </Card>
    </div>
  );
}

const links = [
  { id: 'overview', Icon: LayoutDashboard },
  { id: 'categories', Icon: Shapes },
  { id: 'wallets', Icon: WalletIcon },
  { id: 'account', Icon: UserRound },
] as const;

function AddTransactionButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <Button className="min-h-11 rounded-full" disabled={disabled} onClick={onClick}>
      <Plus aria-hidden="true" /> Nova transação
    </Button>
  );
}

export function FinanceNavbar({
  view,
  onNavigate,
  onAdd,
  canAdd,
}: {
  view: View;
  onNavigate: (view: View) => void;
  onAdd: () => void;
  canAdd: boolean;
}) {
  const [open, setOpen] = useState(false);
  const brand = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const addOnClose = useRef(false);
  const showAdd = view === 'transactions' || view === 'overview';
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 48rem)');
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setOpen(false);
    }
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const pages = links.map(({ id, Icon }) => (
    <Button
      key={id}
      variant={view === id ? 'secondary' : 'ghost'}
      className="min-h-11 justify-start rounded-full"
      aria-current={view === id ? 'page' : undefined}
      onClick={() => {
        setOpen(false);
        onNavigate(id);
      }}
    >
      <Icon aria-hidden="true" /> {viewLabels[id]}
    </Button>
  ));

  return (
    <header className="finance-header shrink-0">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-2 rounded-full bg-card p-1 shadow-lg ring-1 ring-border md:w-fit md:max-w-none md:gap-3">
        <Button
          ref={brand}
          variant="ghost"
          className="min-h-11 rounded-full px-3 font-semibold"
          aria-current={view === 'transactions' ? 'page' : undefined}
          onClick={() => onNavigate('transactions')}
        >
          <ContasMark className="size-7 rounded-full" alt="" />
          Contas da casa
        </Button>
        <nav aria-label="Menu principal" className="hidden items-center gap-1 md:flex">
          {pages}
        </nav>
        {showAdd && (
          <div className="hidden md:block">
            <AddTransactionButton disabled={!canAdd} onClick={onAdd} />
          </div>
        )}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button
              ref={menu}
              variant="ghost"
              size="icon"
              className="size-11 rounded-full md:hidden"
              aria-label="Abrir menu principal"
            >
              <Menu aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const trigger = menu.current?.getClientRects().length ? menu.current : brand.current;
              trigger?.focus();
              if (addOnClose.current) {
                addOnClose.current = false;
                onAdd();
              }
            }}
          >
            <SheetHeader className="flex-row items-center justify-between text-left">
              <SheetTitle>Menu principal</SheetTitle>
              <SheetDescription className="sr-only">Navegação do Contas da casa</SheetDescription>
              <SheetClose asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 rounded-full"
                  aria-label="Fechar menu"
                >
                  <X aria-hidden="true" />
                </Button>
              </SheetClose>
            </SheetHeader>
            <nav aria-label="Menu principal" className="grid gap-1">
              {pages}
            </nav>
            {showAdd && (
              <AddTransactionButton
                disabled={!canAdd}
                onClick={() => {
                  addOnClose.current = true;
                  setOpen(false);
                }}
              />
            )}
          </SheetContent>
        </Sheet>
      </div>
      {showAdd && (
        <Button
          type="button"
          size="icon"
          className="finance-floating-add fixed z-10 size-(--finance-floating-add-size) rounded-full shadow-lg md:hidden"
          aria-label="Nova transação"
          disabled={!canAdd}
          onClick={(event) => {
            event.currentTarget.focus();
            onAdd();
          }}
        >
          <Plus className="size-6" aria-hidden="true" />
        </Button>
      )}
    </header>
  );
}
