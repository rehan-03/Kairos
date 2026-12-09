import Link from 'next/link';
import { BellRing, ArrowRight } from 'lucide-react';
import { formatINR } from '@/lib/format';

export interface ChasePriorityItem {
  invoiceId?: string;
  invoice_id?: string;
  customerName?: string;
  customer_name?: string;
  contactName?: string | null;
  amount?: number | string;
  remaining_balance?: number;
  dueDate?: string;
  due_date?: string;
  daysOverdue?: number;
  days_overdue?: number;
  lastReminderAt?: string | null;
  last_reminder_at?: string | null;
  [key: string]: any;
}

export interface ChasePriorityListProps {
  items?: (ChasePriorityItem | Record<string, any>)[] | null;
}


const weekdayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' });
const dayMonthFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

function formatDate(value?: string | null): string {
  if (!value) return 'None';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'None';
  return `${weekdayFormat.format(date)} ${dayMonthFormat.format(date)}`;
}

function formatAmount(value: number | string): string {
  const numeric = typeof value === 'number' ? value : Number(value);
  return formatINR(Number.isFinite(numeric) ? numeric : 0);
}

function getInitials(name: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function ChasePriorityList({ items }: ChasePriorityListProps) {
  const safeItems = Array.isArray(items) ? items : [];

  if (safeItems.length === 0) {
    return (
      <div className="w-full rounded-[var(--radius)] border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-sm">
        <p className="font-medium text-foreground">Nothing is overdue</p>
        <p className="mt-1 text-xs text-muted-foreground">No one needs chasing today. Great work!</p>
      </div>
    );
  }

  return (
    <div
      data-nexen-component="nx_components_ChasePriorityList"
      className="w-full overflow-hidden rounded-[var(--radius)] border border-border bg-card shadow-sm"
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-border text-xs font-medium text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-3">Customer</th>
              <th scope="col" className="px-2 py-3 text-right sm:px-4">Balance due</th>
              <th scope="col" className="hidden px-4 py-3 md:table-cell">Due date</th>
              <th scope="col" className="hidden px-4 py-3 text-center md:table-cell">Timing</th>
              <th scope="col" className="hidden px-4 py-3 xl:table-cell">Last reminder</th>
              <th scope="col" className="px-3 py-3 text-right"><span className="sr-only">Action</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {safeItems.map((item, index) => {
              const invoiceId = item.invoiceId ?? item.invoice_id ?? `chase-${index}`;
              const customerName = item.customerName ?? item.customer_name ?? 'Customer';
              const amount = item.amount ?? item.remainingBalance ?? item.remaining_balance ?? 0;
              const dueDate = item.dueDate ?? item.due_date ?? '';
              const daysOverdue = item.daysOverdue ?? item.days_overdue ?? 0;
              const timing = daysOverdue > 0 ? `${daysOverdue}d late` : 'Upcoming';
              const timingColor = daysOverdue > 0 ? 'text-destructive' : 'text-muted-foreground';
              const lastReminderAt = item.lastReminderAt ?? item.last_reminder_at ?? null;
              const initials = getInitials(customerName);

              return (
                <tr
                  key={invoiceId}
                  className="group transition-colors hover:bg-muted/40"
                >
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground sm:flex">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="max-w-56 break-words font-medium text-foreground">
                          {customerName}
                        </div>
                        {item.contactName ? (
                          <div className="hidden max-w-56 truncate text-xs text-muted-foreground md:block">
                            {item.contactName}
                          </div>
                        ) : null}
                        <div className={`text-xs md:hidden ${timingColor}`}>{timing}</div>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 text-right font-mono text-sm font-semibold tabular-nums text-foreground sm:px-4">
                    {formatAmount(amount)}
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-xs text-muted-foreground md:table-cell">
                    {formatDate(dueDate)}
                  </td>
                  <td className="hidden px-4 py-3 text-center md:table-cell">
                    <span className={`text-xs font-medium ${timingColor}`}>{timing}</span>
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-xs text-muted-foreground xl:table-cell">
                    {formatDate(lastReminderAt)}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Link
                      href={`/reminder-draft?invoice=${invoiceId}`}
                      aria-label={`Draft reminder for ${customerName}`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      <span>Draft<span className="hidden sm:inline"> reminder</span></span>
                      <ArrowRight className="hidden h-3 w-3 opacity-70 sm:block" aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
