import { timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { runReminderSweep } from '@/lib/event-reminders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A sweep stops itself at ~45s; leave headroom for the response.
export const maxDuration = 60;

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  // Fail closed: without a configured secret nobody can trigger sends.
  if (!secret) return false;
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Sends due event reminders (24h and 2h before). Call every ~10 minutes with
 * `Authorization: Bearer $CRON_SECRET` — Vercel Cron sends this header automatically, and
 * .github/workflows/event-reminders.yml does the same. Safe to call as often as you like.
 * Add `?dryRun=1` to see what would be sent without sending anything.
 */
async function handle(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'CRON_SECRET is not configured' }, { status: 503 });
  }
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const dryRun = request.nextUrl.searchParams.get('dryRun') === '1';
    const result = await runReminderSweep({ dryRun });
    if (result.sent || result.failed || result.deferred) {
      console.log('Event reminders:', JSON.stringify({ ...result, wouldSend: undefined }));
    }
    return NextResponse.json(result, { status: result.ok ? 200 : 500 });
  } catch (error) {
    console.error('Event reminder sweep error:', error);
    return NextResponse.json({ ok: false, error: 'Reminder sweep failed' }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
