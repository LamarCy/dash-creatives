// POST /store/print-fulfil  { session_id: "cs_..." }
// Called by /prints/thanks right after payment. Safe to call any number of
// times: one paid session → one Prodigi order (see lib/prints.mts).
import { json, stripeClient } from './lib/catalog.mts';
import { fulfilPrintSession } from './lib/prints.mts';

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
  const stripe = stripeClient();
  if (!stripe) return json({ ok: false, error: 'store_not_ready' }, 503);

  let sessionId = '';
  try {
    ({ session_id: sessionId } = await req.json());
  } catch {
    return json({ ok: false, error: 'bad_json' }, 400);
  }
  if (typeof sessionId !== 'string' || !/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) {
    return json({ ok: false, error: 'bad_session_id' }, 400);
  }

  try {
    const result = await fulfilPrintSession(stripe, sessionId);
    const ok = result.state === 'submitted' || result.state === 'already';
    // The buyer's page only needs to know it's in hand; details stay in logs.
    return json({ ok, state: result.state }, ok ? 200 : result.state === 'unpaid' ? 402 : 202);
  } catch (err) {
    console.error('print_fulfil_failed', err instanceof Error ? err.message : err);
    return json({ ok: false, state: 'pending' }, 202);
  }
};

export const config = { path: '/store/print-fulfil' };
