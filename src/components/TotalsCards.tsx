type Amount = number | string;

export interface TotalsCardsProps {
  outstanding?: Amount;
  overdue?: Amount;
  expectedThisWeek?: Amount;
  openCount?: number;
  overdueCount?: number;
  expectedCount?: number;
}

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function toAmount(value: Amount | undefined): number {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

function toCount(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

interface TotalCardProps {
  label: string;
  amount: number;
  note: string;
  highlight?: boolean;
}

function TotalCard({ label, amount, note, highlight }: TotalCardProps) {
  return (
    <div className="min-w-0 px-4 py-3 sm:px-5 sm:py-4">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        <span className={`block break-words font-mono text-xl font-semibold tracking-tight tabular-nums sm:text-2xl ${highlight && amount > 0 ? 'text-destructive' : 'text-foreground'}`}>
          {currency.format(amount)}
        </span>
        <span className="text-xs text-muted-foreground">{note}</span>
      </dd>
    </div>
  );
}

export default function TotalsCards(props: TotalsCardsProps) {
  const outstanding = toAmount(props.outstanding);
  const overdue = toAmount(props.overdue);
  const expectedThisWeek = toAmount(props.expectedThisWeek);

  const openCount = toCount(props.openCount);
  const overdueCount = toCount(props.overdueCount);
  const expectedCount = toCount(props.expectedCount);

  const isEmpty = openCount === 0 && overdueCount === 0 && expectedCount === 0;

  return (
    <section data-nexen-component="nx_components_TotalsCards" aria-label="Totals" className="flex flex-col gap-3">
      <dl className="grid divide-y divide-border rounded-lg border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <TotalCard
          label="Outstanding"
          amount={outstanding}
          note={plural(openCount, 'open invoice', 'open invoices')}
        />
        <TotalCard
          label="Overdue"
          amount={overdue}
          note={`${overdueCount} past due`}
          highlight
        />
        <TotalCard
          label="Expected this week"
          amount={expectedThisWeek}
          note={`${expectedCount} expected in 7 days`}
        />
      </dl>
      {isEmpty ? (
        <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          No open balances right now. New invoices will show up here.
        </div>
      ) : null}
    </section>
  );
}
