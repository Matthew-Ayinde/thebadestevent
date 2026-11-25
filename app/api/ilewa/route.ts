import { v2 as cloudinary } from 'cloudinary';
import { connectDB } from '@/lib/mongodb';
import { CLOUDINARY_ROOT_FOLDER, deleteCloudinaryAssets } from '@/lib/cloudinary';
import {
  AGE_OPTIONS,
  CONVERSATION_OPTIONS,
  CREDIT_OPTIONS,
  FOUNDING_FILTER,
  HEARD_FROM_OPTIONS,
  HomecomingStory,
  MOVED_WITH_OPTIONS,
  PLANNED_OPTIONS,
  WALL_SIZE,
} from '@/models/HomecomingStory';
import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/auth';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { linkVisitorIdentity } from '@/lib/analytics/identify';
import { rateLimit, RATE_LIMITS, tooManyRequests } from '@/lib/rate-limit';
import { rateLimitKey } from '@/lib/client-ip';

export const runtime = 'nodejs';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// The browser shrinks photos before sending; the request as a whole has to
// stay under the host's ~4.5 MB body limit.
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_PHOTO_BYTES = 4.2 * 1024 * 1024;
const MAX_PHOTOS = 3;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const optionalText = (max: number) =>
  z.string().trim().max(max, `Please keep this under ${max} characters`).optional().transform(v => v || undefined);

const requiredText = (max: number, message: string) =>
  z.string({ required_error: message }).trim().min(1, message).max(max, `Please keep this under ${max} characters`);

const optionalChoice = <T extends readonly [string, ...string[]]>(options: T) =>
  z.union([z.enum(options), z.literal('')]).optional().transform(v => v || undefined);

const mustTick = (message: string) => z.literal(true, { errorMap: () => ({ message }) });

const THIS_YEAR = new Date().getFullYear();

const Schema = z
  .object({
    name: requiredText(120, 'Please enter your full name'),
    email: z.string().trim().email('Please enter a valid email address').max(200),
    whatsapp: optionalText(40),
    instagram: optionalText(80).transform(v => v?.replace(/^@+/, '') || undefined),
    creditAs: z.enum(CREDIT_OPTIONS, {
      errorMap: () => ({ message: 'Please choose how you would like to be credited' }),
    }),
    ageRange: optionalChoice(AGE_OPTIONS),
    work: optionalText(200),

    movedFrom: requiredText(160, 'Please tell us where you lived before moving back'),
    yearsAbroad: requiredText(60, 'Please tell us how many years you lived abroad'),
    movedTo: requiredText(160, 'Please tell us where you moved back to'),
    monthReturned: z.coerce.number({ invalid_type_error: 'Please choose the month you moved back' })
      .int().min(1, 'Please choose the month you moved back').max(12, 'Please choose the month you moved back'),
    yearReturned: z.coerce.number({ invalid_type_error: 'Please choose the year you moved back' })
      .int().min(1960, 'Please choose the year you moved back').max(THIS_YEAR, 'Please choose the year you moved back'),
    movedWith: optionalChoice(MOVED_WITH_OPTIONS),
    planned: optionalChoice(PLANNED_OPTIONS),

    whyHome: requiredText(4000, 'Please tell us what made you decide to come home'),
    planning: optionalText(4000),
    surprised: requiredText(4000, 'Please tell us what surprised you most in your first three months'),
    cost: optionalText(4000),
    hardestAdjustment: optionalText(4000),
    ordinaryDay: optionalText(4000),
    miss: optionalText(4000),
    whyStayed: requiredText(4000, 'Please tell us what made you stay'),
    wishToldBefore: requiredText(300, 'Please share one thing you wish someone had told you'),
    advice: optionalText(1000),

    conversation: z.enum(CONVERSATION_OPTIONS, {
      errorMap: () => ({ message: 'Please let us know if you are open to a short conversation' }),
    }),
    wantsUpdates: z.boolean().optional().default(false),
    heardFrom: optionalChoice(HEARD_FROM_OPTIONS),

    consentTrue: mustTick('Please confirm this story is your own'),
    consentPublish: mustTick('Please give permission to edit and publish your story'),
    consentRemoval: mustTick('Please confirm you understand how to have your entry removed'),
    consentContact: mustTick('Please agree that we can contact you about your submission'),
  })
  .superRefine((d, ctx) => {
    const now = new Date();
    if (d.yearReturned === now.getFullYear() && d.monthReturned > now.getMonth() + 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['monthReturned'], message: 'Please choose a month that has already passed' });
    }
  });

function uploadPhoto(file: File): Promise<string> {
  return file.arrayBuffer().then(
    bytes =>
      new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: `${CLOUDINARY_ROOT_FOLDER}/feedback`,
            resource_type: 'image',
            transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }],
          },
          (error, result) => {
            if (error || !result) reject(error ?? new Error('Upload failed'));
            else resolve(result.secure_url);
          }
        );
        stream.end(Buffer.from(bytes));
      })
  );
}

function badRequest(error: string) {
  return NextResponse.json({ error, code: 'VALIDATION_ERROR' }, { status: 400 });
}

export async function POST(request: NextRequest) {
  try {
    const limited = await rateLimit(RATE_LIMITS.formSubmit, rateLimitKey(request.headers));
    if (!limited.ok) return tooManyRequests(limited, 'Too many submissions. Please wait a few minutes and try again.');

    const form = await request.formData();
    const raw = form.get('data');
    if (typeof raw !== 'string') return badRequest('Missing form data');
    const { whyHome, consentTrue, consentPublish, consentRemoval, consentContact, ...validated } = Schema.parse(JSON.parse(raw));

    const photos = form.getAll('photos').filter((p): p is File => p instanceof File && p.size > 0);
    if (photos.length > MAX_PHOTOS) return badRequest(`Please upload up to ${MAX_PHOTOS} photos`);
    if (photos.some(p => !PHOTO_TYPES.includes(p.type))) return badRequest('Please upload JPG, PNG or WebP photos');
    if (photos.some(p => p.size > MAX_PHOTO_BYTES) || photos.reduce((n, p) => n + p.size, 0) > MAX_TOTAL_PHOTO_BYTES) {
      return badRequest('Those photos are too large, please pick smaller ones or fewer of them');
    }

    const photoUrls: string[] = [];
    let submission;
    try {
      for (const photo of photos) photoUrls.push(await uploadPhoto(photo));
      await connectDB();
      submission = await HomecomingStory.create({
        ...validated,
        stage: 'Returned',
        story: whyHome,
        photoUrl: photoUrls[0],
        photoUrls: photoUrls.length ? photoUrls : undefined,
        // Every founding contributor agrees to publication once they approve the final version.
        contentConsent: true,
        consentedAt: new Date(),
        // A handle is only shown beside a story credited with the full name;
        // next to a first name or "Anonymous" it would say who they are.
        wantsTag: validated.creditAs === 'Full name' && !!validated.instagram,
      });
    } catch (error) {
      await deleteCloudinaryAssets(photoUrls);
      throw error;
    }

    await linkVisitorIdentity(request, {
      source: 'feedback',
      submissionId: String(submission._id),
      name: validated.name,
      email: validated.email,
    });

    // Their place in the founding 100, counted at the moment they joined.
    const contributorNo = await HomecomingStory.countDocuments({
      ...FOUNDING_FILTER,
      createdAt: { $lte: submission.createdAt },
    });
    revalidatePath('/ilewa');

    return NextResponse.json({ success: true, id: submission._id, contributorNo }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return badRequest(error.errors[0].message);
    if (error instanceof SyntaxError) return badRequest('Invalid form data');
    console.error('Homecoming story submission error:', error);
    return NextResponse.json({ error: 'Failed to submit your story' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const limit = Math.max(1, parseInt(searchParams.get('limit') || '20', 10) || 20);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

    await connectDB();
    const [total, featuredCount] = await Promise.all([
      HomecomingStory.countDocuments(),
      HomecomingStory.countDocuments({ featured: true }),
    ]);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const currentPage = Math.min(page, totalPages);

    const submissions = await HomecomingStory.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip((currentPage - 1) * limit);

    return NextResponse.json({ submissions, total, limit, page: currentPage, totalPages, featuredCount, wallSize: WALL_SIZE }, { status: 200 });
  } catch (error) {
    console.error('Homecoming story fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch stories' }, { status: 500 });
  }
}
