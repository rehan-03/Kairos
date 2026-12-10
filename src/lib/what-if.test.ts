import { describe, expect, it, vi } from 'vitest';
import { runWhatIf } from '@/modules/what-if';
import type { ForecastInput } from '@/modules/cash-forecast';

vi.mock('@/modules/cash-forecast', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/cash-forecast')>();
  return {
    ...actual,
    buildForecastInput: vi.fn(),
  };
});

function sampleInput(): ForecastInput {
  return {
    today: '2026-12-10',
    horizonEnd: '2027-01-08',
    openingKey: '2026-12-01',
    openingCash: 6000,
    paymentsSince: 0,
    billsPaidSince: 0,
    currentCash: 6000,
    cashBuffer: 5000,
    activeCustomerIds: new Set(['c1', 'c2']),
    paidDelaysByCustomer: new Map(),
    overdueDaysByCustomer: new Map(),
    inflows: [
      {
        receiptId: 'inv-1',
        invoiceId: 'inv-1',
        customerId: 'c1',
        customerName: 'Ananya',
        label: 'Dec tuition',
        amount: 4000,
        period: '2026-12',
        expectedDate: '2026-12-12',
        expectedReceiptDate: '2026-12-12',
        atRisk: false,
        projected: false,
      },
    ],
    outflows: [{ name: 'Rent', amount: 8000, date: '2026-12-15' }],
  };
}

describe('runWhatIf', () => {
  it('runs the five_latest_payers_15_days_late preset even with only open inflows and computes shortfall impact', async () => {
    const { buildForecastInput } = await import('@/modules/cash-forecast');
    (buildForecastInput as any).mockResolvedValue(sampleInput());

    const result = await runWhatIf({
      horizon: '30',
      preset: 'five_latest_payers_15_days_late',
    });

    expect(result.customerIds).toEqual(['c1']);
    expect(result.base.lowestBalance).toBe(2000);
    expect(result.base.firstBelowBufferDate).toBe('2026-12-15');
    expect(result.scenario.lowestBalance).toBe(-2000);
    expect(result.changeInLowestBalance).toBe(-4000);
  });

  it('removes this month receipts for selected customers in does_not_pay mode', async () => {
    const { buildForecastInput } = await import('@/modules/cash-forecast');
    (buildForecastInput as any).mockResolvedValue(sampleInput());

    const result = await runWhatIf({
      horizon: '30',
      change: 'does_not_pay',
      customer_ids: 'c1',
    });

    expect(result.base.lowestBalance).toBe(2000);
    expect(result.scenario.lowestBalance).toBe(-2000);
    expect(result.changeInLowestBalance).toBe(-4000);
  });
});
