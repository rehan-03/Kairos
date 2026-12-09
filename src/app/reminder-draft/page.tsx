import { getWhatsAppCloudConfig } from '@/lib/whatsapp-cloud';
import ReminderComposer from './ReminderComposer';

export default async function ReminderDraftPage({ searchParams }: {
  searchParams: Promise<{ invoice?: string; invoiceId?: string }>;
}) {
  const query = await searchParams;
  return <ReminderComposer initialInvoiceId={query.invoice ?? query.invoiceId ?? ''} cloudConfigured={Boolean(getWhatsAppCloudConfig())} />;
}
