// GET /store/prints-status → { ready } — the /prints Buy buttons switch on
// only when Stripe and the Prodigi key are both set in Netlify.
import { json } from './lib/catalog.mts';
import { prodigiReady } from './lib/prints.mts';

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'GET') return json({ ok: false, error: 'method_not_allowed' }, 405);
  const stripe = Boolean(process.env.STRIPE_SECRET_KEY);
  return json({ ok: true, ready: stripe && prodigiReady() });
};

export const config = { path: '/store/prints-status' };
