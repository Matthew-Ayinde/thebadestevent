import { Star } from 'lucide-react';
import { RATING_MAX, formatRating, type RecapMetric } from '@/lib/event-site';

/**
 * The tear-off half of the recap stub: an optional featured guest rating, then the counts in a
 * dashed-ruled grid (1–3 in a row, 4 as a 2×2). Renders nothing when there is nothing to show.
 * Hook-free so the admin editor can preview it with the same markup.
 */
export function RecapHighlights({ rating, metrics }: { rating: number | null; metrics: RecapMetric[] }) {
  if (rating === null && metrics.length === 0) return null;
  const cols = metrics.length === 4 ? 2 : Math.max(1, metrics.length);

  return (
    <div className="border-t border-dashed border-(--hm-line)">
      {rating !== null && (
        <div className={`flex flex-col items-center px-6 py-6 text-center ${metrics.length ? 'border-b border-(--hm-line)' : ''}`}>
          <p className="text-[0.62rem] uppercase tracking-[0.18em] text-(--hm-dim)">Guest rating</p>
          <p className="relative mt-2 flex items-baseline gap-1 font-serif text-(--hm-cream)">
            <span className="text-5xl leading-none">{formatRating(rating)}</span>
            <span aria-hidden className="text-lg text-(--hm-dim)">/{RATING_MAX}</span>
            <span className="sr-only"> out of {RATING_MAX}</span>
          </p>
          <Stars rating={rating} />
        </div>
      )}

      {metrics.length > 0 && (
        <dl className="grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {metrics.map((m, i) => (
            <div
              key={m.key}
              className={`flex flex-col-reverse justify-end px-3 py-5 text-center ${i % cols ? 'border-l border-(--hm-line)' : ''} ${i >= cols ? 'border-t border-(--hm-line)' : ''}`}
            >
              <dt className="mt-1.5 text-[0.62rem] uppercase leading-snug tracking-[0.18em] text-(--hm-dim)">{m.label}</dt>
              <dd className="font-serif text-2xl leading-none text-(--hm-cream) sm:text-3xl">{m.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

// Matches size-4 / gap-1.5 below, so the filled layer can be clipped to an exact fraction of a star.
const STAR_PX = 16;
const GAP_PX = 6;

/** Five outline stars with an accent-filled layer clipped to the rating (4.5 → four and a half). */
function Stars({ rating }: { rating: number }) {
  const whole = Math.floor(rating);
  const filledPx = whole * (STAR_PX + GAP_PX) + (rating - whole) * STAR_PX;
  const row = (filled: boolean) =>
    Array.from({ length: RATING_MAX }, (_, i) => (
      <Star
        key={i}
        className={`size-4 shrink-0 ${filled ? 'fill-(--hm-accent) text-(--hm-accent)' : 'text-(--hm-line)'}`}
        strokeWidth={1.5}
      />
    ));
  return (
    <div aria-hidden className="relative mt-3 flex gap-1.5">
      {row(false)}
      <div className="absolute inset-y-0 left-0 flex gap-1.5 overflow-hidden" style={{ width: filledPx }}>
        {row(true)}
      </div>
    </div>
  );
}
