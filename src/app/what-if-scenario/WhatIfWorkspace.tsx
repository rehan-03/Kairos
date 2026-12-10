'use client';

import { useState } from 'react';
import ScenarioBuilder, { type ScenarioOutcome } from '@/components/ScenarioBuilder';
import ScenarioResults from '@/components/ScenarioResults';

export default function WhatIfWorkspace() {
  const [outcome, setOutcome] = useState<ScenarioOutcome | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className="min-w-0 rounded-xl border border-border bg-card p-5 shadow-sm">
        <ScenarioBuilder onResult={setOutcome} onRunningChange={setIsRunning} />
      </section>
      <section className="min-w-0 rounded-xl border border-border bg-card p-5 shadow-sm">
        <ScenarioResults
          base={outcome?.base ?? null}
          scenario={outcome?.scenario ?? null}
          changeInLowestBalance={outcome?.changeInLowestBalance ?? outcome?.change_in_lowest_balance ?? null}
          changeInFirstShortfallDays={
            outcome?.changeInFirstShortfallDays ?? outcome?.change_in_first_shortfall_days ?? null
          }
          isRunning={isRunning}
        />
      </section>
    </div>
  );
}
