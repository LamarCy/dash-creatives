// Print fulfilment: a paid Stripe Checkout session → one Prodigi order.
//
// No webhook secret to manage. Two callers share fulfilPrintSession():
//   • /store/print-fulfil — the thank-you page calls it right after payment
//   • print-sweep         — a scheduled job every 15 min catches any buyer
//                           who closed the tab before the thank-you page
// A Blobs record per session (written with onlyIfNew) makes sure each paid
// session becomes exactly one Prodigi order, whichever caller gets there first.
import type Stripe from 'stripe';
import { getStore, type Store } from '@netlify/blobs';
import { DEFAULT_PRINT_FILE_BASE, findPrint } from '../../../src/data/prints.ts';

export const PRINT_KIND = 'print';

export function printOrdersStore(): Store {
  return getStore({ name: 'print-orders', consistency: 'strong' });
}

export function prodigiReady(): boolean {
  return Boolean(process.env.PRODIGI_API_KEY);
}

const PRODIGI_URL = () => (process.env.PRODIGI_API_URL || 'https://api.prodigi.com/v5').replace(/\/$/, '');
const PRINT_FILE_BASE = () => {
  const b = process.env.PRINT_FILE_BASE || DEFAULT_PRINT_FILE_BASE;
  return b.endsWith('/') ? b : `${b}/`;
};

export type FulfilResult =
  | { state: 'submitted'; prodigiOrderId: string | null }
  | { state: 'already'; record: unknown }
  | { state: 'unpaid' }
  | { state: 'not_a_print' }
  | { state: 'not_ready' }
  | { state: 'failed'; error: string };

interface ShippingDetails {
  name?: string | null;
  address?: Stripe.Address | null;
}

function shippingOf(session: Stripe.Checkout.Session): ShippingDetails | null {
  // Newer Stripe API versions moved this under collected_information.
  const s = session as unknown as {
    collected_information?: { shipping_details?: ShippingDetails | null } | null;
    shipping_details?: ShippingDetails | null;
  };
  return s.collected_information?.shipping_details ?? s.shipping_details ?? null;
}

export async function fulfilPrintSession(stripe: Stripe, sessionOrId: Stripe.Checkout.Session | string): Promise<FulfilResult> {
  const session =
    typeof sessionOrId === 'string' ? await stripe.checkout.sessions.retrieve(sessionOrId) : sessionOrId;

  if (session.metadata?.kind !== PRINT_KIND) return { state: 'not_a_print' };
  if (session.payment_status !== 'paid') return { state: 'unpaid' };
  if (!prodigiReady()) return { state: 'not_ready' };

  const match = findPrint(session.metadata?.piece, session.metadata?.size);
  if (!match) return { state: 'failed', error: 'unknown_print' };

  const ship = shippingOf(session);
  const addr = ship?.address;
  if (!addr?.line1 || !addr.country) return { state: 'failed', error: 'missing_shipping_address' };

  const store = printOrdersStore();
  const key = `sessions/${session.id}`;
  const claim = await store.setJSON(
    key,
    { status: 'claimed', at: new Date().toISOString() },
    { onlyIfNew: true },
  );
  if (!claim.modified) {
    return { state: 'already', record: await store.get(key, { type: 'json' }) };
  }

  // Quantity the buyer chose on Stripe's page (adjustable 1–5).
  let quantity = 1;
  try {
    const items = await stripe.checkout.sessions.listLineItems(session.id, { limit: 5 });
    quantity = Math.max(1, Math.min(5, items.data[0]?.quantity ?? 1));
  } catch (err) {
    console.error('line_items_lookup_failed, defaulting to 1:', err instanceof Error ? err.message : err);
  }

  const body = {
    merchantReference: session.id,
    shippingMethod: process.env.PRODIGI_SHIPPING || 'budget',
    submit: true,
    recipient: {
      name: ship?.name || session.customer_details?.name || 'Customer',
      email: session.customer_details?.email ?? undefined,
      address: {
        line1: addr.line1,
        line2: addr.line2 || undefined,
        postalOrZipCode: addr.postal_code ?? '',
        countryCode: addr.country,
        townOrCity: addr.city ?? '',
        stateOrCounty: addr.state || undefined,
      },
    },
    items: [
      {
        merchantReference: `${match.piece.slug}-${match.size.id}`,
        sku: match.size.prodigiSku,
        quantity,
        sizing: 'fitPrintArea',
        assets: [{ printArea: 'default', url: `${PRINT_FILE_BASE()}${match.piece.masterFile}` }],
      },
    ],
  };

  try {
    const res = await fetch(`${PRODIGI_URL()}/orders`, {
      method: 'POST',
      headers: { 'X-API-Key': process.env.PRODIGI_API_KEY as string, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`prodigi_${res.status}: ${text.slice(0, 500)}`);
    let prodigiOrderId: string | null = null;
    try {
      const data = JSON.parse(text);
      prodigiOrderId = data?.order?.id ?? data?.id ?? null;
    } catch {
      /* non-JSON success body; keep going */
    }
    await store.setJSON(key, {
      status: 'submitted',
      at: new Date().toISOString(),
      prodigiOrderId,
      piece: match.piece.slug,
      size: match.size.id,
      quantity,
    });
    console.log('print_order_submitted', session.id, prodigiOrderId);
    return { state: 'submitted', prodigiOrderId };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error('print_order_failed', session.id, error);
    // Release the claim so the next sweep tries again.
    await store.delete(key).catch(() => {});
    return { state: 'failed', error };
  }
}
