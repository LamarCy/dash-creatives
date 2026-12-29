// POST /store/print-checkout  { piece: "brace", size: "11x14" }
// Creates a Stripe Checkout session for one open-edition print and returns
// { url }. Prices come from src/data/prints.ts (no Stripe products to manage).
// After payment, /prints/thanks calls /store/print-fulfil, and the
// print-sweep schedule backs it up, to place the Prodigi order.
import { findPrint, PRINT_SHIPPING_CENTS } from '../../src/data/prints.ts';
import { json, stripeClient } from './lib/catalog.mts';
import { PRINT_KIND, prodigiReady } from './lib/prints.mts';

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);

  const stripe = stripeClient();
  if (!stripe || !prodigiReady()) return json({ ok: false, error: 'prints_not_ready' }, 503);

  let piece: unknown;
  let size: unknown;
  try {
    ({ piece, size } = await req.json());
  } catch {
    return json({ ok: false, error: 'bad_json' }, 400);
  }
  const match = findPrint(piece, size);
  if (!match) return json({ ok: false, error: 'unknown_print' }, 400);

  const origin = req.headers.get('origin') ?? new URL(req.url).origin;
  const name = `${match.piece.title} — giclée print, ${match.size.label}`;

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          quantity: 1,
          adjustable_quantity: { enabled: true, minimum: 1, maximum: 5 },
          price_data: {
            currency: 'usd',
            unit_amount: match.size.priceCents,
            product_data: {
              name,
              description: `D. Lamar · ${match.piece.year} · Open edition on Hahnemühle Photo Rag cotton paper · Made to order`,
              images: [new URL(match.piece.image, 'https://cprice.studio').toString()],
            },
          },
        },
      ],
      shipping_address_collection: { allowed_countries: ['US'] },
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            display_name: 'Made to order + shipping',
            fixed_amount: { amount: PRINT_SHIPPING_CENTS, currency: 'usd' },
            delivery_estimate: {
              minimum: { unit: 'business_day', value: 5 },
              maximum: { unit: 'business_day', value: 10 },
            },
          },
        },
      ],
      phone_number_collection: { enabled: false },
      metadata: { kind: PRINT_KIND, piece: match.piece.slug, size: match.size.id },
      payment_intent_data: {
        metadata: { kind: PRINT_KIND, piece: match.piece.slug, size: match.size.id },
      },
      customer_creation: 'always',
      success_url: `${origin}/prints/thanks?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/prints#${match.piece.slug}`,
    });
    return json({ ok: true, url: session.url });
  } catch (err) {
    console.error('print_checkout_failed', err instanceof Error ? err.message : err);
    return json({ ok: false, error: 'checkout_failed' }, 502);
  }
};

export const config = { path: '/store/print-checkout' };
