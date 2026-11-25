// ILÉ WA by RÌNWÁ: answer options and links shared by the page, the form and
// the API. Plain values only, so client components can import it without
// pulling in the database model.

export const CREDIT_OPTIONS = ['Full name', 'First name only', 'Anonymous'] as const;
export const AGE_OPTIONS = ['18–24', '25–34', '35–44', '45–54', '55+'] as const;
export const MOVED_WITH_OPTIONS = ['Alone', 'Partner', 'Family with children', 'Other'] as const;
export const PLANNED_OPTIONS = ['Fully planned', 'Half-planned', 'It just happened'] as const;
export const CONVERSATION_OPTIONS = ['Yes', 'Maybe', 'Prefer written only'] as const;
export const HEARD_FROM_OPTIONS = ['Instagram', 'Google', 'A friend', 'Other'] as const;

/** The archive opens with this many founding stories. */
export const FOUNDING_SPOTS = 100;

export const ILEWA = {
  email: 'info@rinwahospitality.com',
  instagramHandle: '@rinwahospitality',
  instagramUrl: 'https://instagram.com/rinwahospitality',
  hashtag: '#ILEWAbyRINWA',
  // TODO: swap in the direct link to the Entry 01 Instagram post.
  entry01Url: 'https://instagram.com/rinwahospitality',
  bookingUrl: 'https://cal.com/rinwa',
  replyWithin: '5 working days',
} as const;

/** The name a story is published under, following the storyteller's choice. */
export function creditName(s: { creditAs: string; name?: string }): string {
  const name = s.name?.trim();
  if (s.creditAs === 'Anonymous' || !name) return 'Anonymous';
  if (s.creditAs === 'First name only') return name.split(/\s+/)[0];
  return name;
}
