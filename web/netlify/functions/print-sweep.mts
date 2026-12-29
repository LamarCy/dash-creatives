// Scheduled every 15 minutes: places the Prodigi order for any paid print
// checkout from the last 3 days that doesn't have one yet (for buyers who
// closed the tab before the thank-you page loaded).
import { stripeClient } from './lib/catalog.mts';
import { fulfilPrintSession, PRINT_KIND, prodigiReady } from './lib/prints.mts';

export default async (): Promise<void> => {
  const stripe = stripeClient();
  if (!stripe || !prodigiReady()) return;

  const since = Math.floor(Date.now() / 1000) - 3 * 24 * 60 * 60;
  let checked = 0;
  for await (const session of stripe.checkout.sessions.list({ created: { gte: since }, status: 'complete', limit: 100 })) {
    if (++checked > 500) break;
    if (session.metadata?.kind !== PRINT_KIND || session.payment_status !== 'paid') continue;
    try {
      const result = await fulfilPrintSession(stripe, session);
      if (result.state !== 'already') console.log('print_sweep', session.id, result.state);
    } catch (err) {
      console.error('print_sweep_failed', session.id, err instanceof Error ? err.message : err);
    }
  }
};

export const config = { schedule: '*/15 * * * *' };
