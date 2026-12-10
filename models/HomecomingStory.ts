import mongoose, { Schema, Document } from 'mongoose';

import { CREDIT_OPTIONS, creditName } from '@/lib/ilewa';
import { HomecomingSubmission } from '@/models/HomecomingSubmission';

export {
  AGE_OPTIONS,
  CONVERSATION_OPTIONS,
  CREDIT_OPTIONS,
  FOUNDING_SPOTS,
  HEARD_FROM_OPTIONS,
  MOVED_WITH_OPTIONS,
  PLANNED_OPTIONS,
  creditName,
} from '@/lib/ilewa';

// 'Nickname' is only on stories sent through the first version of the form.
const STORED_CREDIT_OPTIONS = [...CREDIT_OPTIONS, 'Nickname'] as const;
export type CreditOption = (typeof STORED_CREDIT_OPTIONS)[number];

export const STAGE_OPTIONS = ['Returned', 'Extended', 'Incoming'] as const;
export type StageOption = (typeof STAGE_OPTIONS)[number];

/** How many featured stories fit on the /ilewa wall. */
export const WALL_SIZE = 8;


export interface IHomecomingStory extends Document {
  /** Missing on stories submitted before the question was added. */
  stage?: StageOption;
  creditAs: CreditOption;
  name?: string;

  // ─ Contact (ILÉ WA founding form) ─
  email?: string;
  whatsapp?: string;
  ageRange?: string;
  work?: string;

  // ─ The journey ─
  /** Where they lived before moving back. */
  movedFrom: string;
  yearsAbroad?: string;
  /** Where they moved back to. */
  movedTo?: string;
  /** 1–12, alongside yearReturned. */
  monthReturned?: number;
  /** Not asked of Incoming storytellers, who haven't moved back yet. */
  yearReturned?: number;
  movedWith?: string;
  planned?: string;

  // ─ The story ─
  /** First form: their story in one box. Founding form: what made them decide to come home. */
  story: string;
  planning?: string;
  surprised?: string;
  cost?: string;
  hardestAdjustment?: string;
  ordinaryDay?: string;
  miss?: string;
  whyStayed?: string;
  wishToldBefore?: string;
  advice?: string;

  /** First photo, kept separately because the wall and older stories use it. */
  photoUrl?: string;
  photoUrls?: string[];

  // ─ Next steps ─
  conversation?: string;
  wantsUpdates?: boolean;
  heardFrom?: string;

  // ─ First form only ─
  tiktok?: string;
  twitter?: string;
  linkedin?: string;
  wishedHelpWith?: string;
  wishPrepared?: string;
  landingThoughts?: string;

  instagram?: string;
  wantsTag: boolean;
  contentConsent: boolean;
  /** When they ticked the founding form's consent boxes. */
  consentedAt?: Date;
  // Only consented stories can be featured; featured ones show on /ilewa.
  featured: boolean;
  /** When it was last put on the wall; the wall shows newest first. */
  featuredAt?: Date;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

const HomecomingStorySchema = new Schema<IHomecomingStory>(
  {
    stage: { type: String, enum: STAGE_OPTIONS },
    creditAs: { type: String, enum: STORED_CREDIT_OPTIONS, required: true },
    name: { type: String },
    email: { type: String },
    whatsapp: { type: String },
    ageRange: { type: String },
    work: { type: String },
    movedFrom: { type: String, required: true },
    yearsAbroad: { type: String },
    movedTo: { type: String },
    monthReturned: { type: Number },
    yearReturned: { type: Number },
    movedWith: { type: String },
    planned: { type: String },
    story: { type: String, required: true },
    planning: { type: String },
    surprised: { type: String },
    cost: { type: String },
    hardestAdjustment: { type: String },
    ordinaryDay: { type: String },
    miss: { type: String },
    whyStayed: { type: String },
    wishToldBefore: { type: String },
    advice: { type: String },
    photoUrl: { type: String },
    photoUrls: { type: [String], default: undefined },
    conversation: { type: String },
    wantsUpdates: { type: Boolean },
    heardFrom: { type: String },
    instagram: { type: String },
    tiktok: { type: String },
    twitter: { type: String },
    linkedin: { type: String },
    wantsTag: { type: Boolean, default: false },
    wishedHelpWith: { type: String },
    wishPrepared: { type: String },
    landingThoughts: { type: String },
    contentConsent: { type: Boolean, required: true },
    consentedAt: { type: Date },
    featured: { type: Boolean, default: false, index: true },
    featuredAt: { type: Date },
    status: { type: String, default: 'new' },
  },
  { timestamps: true }
);

export const HomecomingStory =
  mongoose.models.HomecomingStory ||
  mongoose.model<IHomecomingStory>('HomecomingStory', HomecomingStorySchema);

/**
 * Spots claimed in the founding 100: every story, plus every entry from the
 * older homecoming form. With `upTo`, only those sent in by then.
 */
export async function countFoundingClaims(upTo?: Date): Promise<number> {
  const filter = upTo ? { createdAt: { $lte: upTo } } : {};
  const [stories, submissions] = await Promise.all([
    HomecomingStory.countDocuments(filter),
    HomecomingSubmission.countDocuments(filter),
  ]);
  return stories + submissions;
}

/** Every photo on a story, old (single photo) or new (up to three). */
export function storyPhotos(s: { photoUrl?: string; photoUrls?: string[] }): string[] {
  if (s.photoUrls?.length) return s.photoUrls;
  return s.photoUrl ? [s.photoUrl] : [];
}

/** What a public visitor is allowed to see of a featured story. */
export interface PublicStory {
  id: string;
  displayName: string;
  movedFrom: string;
  movedTo?: string;
  yearReturned?: number;
  photoUrl?: string;
  story: string;
  /** A short line pulled out above the story. */
  quote?: string;
  quoteLabel?: string;
  handle?: string;
}

export function toPublicStory(s: IHomecomingStory): PublicStory {
  const handle = s.wantsTag ? s.instagram || s.tiktok || s.twitter : undefined;
  const quote = s.wishToldBefore
    ? { quote: s.wishToldBefore, quoteLabel: 'What they wish someone had told them' }
    : s.landingThoughts
      ? { quote: s.landingThoughts, quoteLabel: 'On the moment they landed' }
      : {};
  return {
    id: String(s._id),
    displayName: creditName(s),
    movedFrom: s.movedFrom,
    movedTo: s.movedTo,
    yearReturned: s.yearReturned,
    photoUrl: s.photoUrl,
    story: [s.story, s.whyStayed].filter(Boolean).join('\n\n'),
    ...quote,
    handle: handle ? `@${handle.replace(/^@/, '')}` : undefined,
  };
}
