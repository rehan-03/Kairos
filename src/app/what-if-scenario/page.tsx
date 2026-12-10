import PageHeader from '@/components/PageHeader';
import WhatIfWorkspace from './WhatIfWorkspace';

export default function WhatIfScenarioPage() {
  return (
    <div data-nexen-component="nx_app_what_if_scenario_page" className="w-full">
      <PageHeader
        title="What-If Scenario Simulation"
        subtitle="Simulate late student payments or fee delays against your cash plan without affecting stored data."
        action={null}
      />
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <WhatIfWorkspace />
      </div>
    </div>
  );
}
