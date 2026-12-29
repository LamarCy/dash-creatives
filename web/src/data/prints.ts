// Open-edition giclée prints, made to order by Prodigi and shipped direct.
// One source of truth for the /prints page AND the checkout/fulfilment
// functions (web/netlify/functions/print-*.mts import this file).
//
// Print files: the full-size scans that were on the site before the
// Sept 2026 1600px cap (commit 13db74e) — still in git history at 7a78e87.
// They are already public there; nothing new is exposed by pointing Prodigi
// at them. To move them somewhere private later, set PRINT_FILE_BASE in
// Netlify to a folder holding files with the same names.

export type PrintSizeId = '8x10' | '11x14' | '16x20';

export interface PrintSize {
  id: PrintSizeId;
  label: string;
  /** What the buyer pays for the print, in cents (shipping is separate). */
  priceCents: number;
  /** Prodigi product: Hahnemühle Photo Rag, 308gsm 100% cotton, giclée. */
  prodigiSku: string;
}

export const PRINT_SIZES: Record<PrintSizeId, PrintSize> = {
  '8x10': { id: '8x10', label: '8 × 10 in', priceCents: 4500, prodigiSku: 'GLOBAL-HPR-8X10' },
  '11x14': { id: '11x14', label: '11 × 14 in', priceCents: 7500, prodigiSku: 'GLOBAL-HPR-11X14' },
  '16x20': { id: '16x20', label: '16 × 20 in', priceCents: 13500, prodigiSku: 'GLOBAL-HPR-16X20' },
};

/** Flat US shipping charged at checkout, in cents. */
export const PRINT_SHIPPING_CENTS = 1000;

export interface PrintPiece {
  slug: string;
  title: string;
  year: number;
  medium: string;
  /** 1600px web image already on the site, for the page and Stripe. */
  image: string;
  /** File name of the full-size print master (see note at top). */
  masterFile: string;
  /** Sizes the master supports at 150+ dpi with the art fitted on the sheet. */
  sizes: PrintSizeId[];
}

export const PRINT_PIECES: PrintPiece[] = [
  {
    slug: 'brace',
    title: 'Brace',
    year: 2017,
    medium: 'Watercolor · India Ink',
    image: '/images/brace.jpg',
    masterFile: 'brace.png',
    sizes: ['8x10', '11x14', '16x20'],
  },
  {
    slug: 'vegas-in-the-pines',
    title: 'Vegas in the Pines',
    year: 2024,
    medium: 'Watercolor · Turmeric Dye',
    image: '/images/vegas-in-the-pines.jpg',
    masterFile: 'vegas-in-the-pines.png',
    sizes: ['8x10', '11x14'],
  },
  {
    slug: 'honeymoon-in-vegas',
    title: 'Honeymoon in Vegas',
    year: 2025,
    medium: 'Watercolor · India Ink',
    image: '/images/honeymoon-in-vegas.jpg',
    masterFile: 'honeymoon-in-vegas.png',
    sizes: ['8x10', '11x14'],
  },
  {
    slug: 'duende',
    title: 'Duende',
    year: 2022,
    medium: 'Watercolor · India Ink',
    image: '/images/duende.jpg',
    masterFile: 'duende.png',
    sizes: ['8x10', '11x14', '16x20'],
  },
  {
    slug: 'palm-springs',
    title: 'Palm Springs',
    year: 2025,
    medium: 'Watercolor · Turmeric Dye',
    image: '/images/palm-springs.jpg',
    masterFile: 'palm-springs.png',
    sizes: ['8x10', '11x14', '16x20'],
  },
  {
    slug: 'the-songwriter',
    title: 'The Songwriter',
    year: 2025,
    medium: 'Watercolor · Turmeric Dye',
    image: '/images/the-songwriter.jpg',
    masterFile: 'the-songwriter.png',
    sizes: ['8x10', '11x14', '16x20'],
  },
  {
    slug: 'untitled-minotauro',
    title: 'Untitled (Minotauro)',
    year: 2023,
    medium: 'Watercolor',
    image: '/images/untitled-minotauro.jpg',
    masterFile: 'untitled-minotauro.png',
    sizes: ['8x10', '11x14', '16x20'],
  },
  {
    slug: 'untitled-house-of-balloons',
    title: 'Untitled (House of Balloons)',
    year: 2012,
    medium: 'Mixed Media',
    image: '/images/untitled-house-of-balloons.jpg',
    masterFile: 'untitled-house-of-balloons.png',
    sizes: ['8x10', '11x14', '16x20'],
  },
];

export const DEFAULT_PRINT_FILE_BASE =
  'https://raw.githubusercontent.com/LamarCy/dash-creatives/7a78e87ca21236b4749dc621df76d3c492169386/web/public/images/';

export function findPrint(slug: unknown, size: unknown): { piece: PrintPiece; size: PrintSize } | null {
  const piece = PRINT_PIECES.find((p) => p.slug === slug);
  if (!piece || typeof size !== 'string' || !piece.sizes.includes(size as PrintSizeId)) return null;
  return { piece, size: PRINT_SIZES[size as PrintSizeId] };
}

export const formatUsd = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
