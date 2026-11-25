// Server-only. Automatic guest reminders 24 hours and 2 hours before each built-in RSVP event.
//
// A scheduler calls /api/cron/event-reminders every few minutes; each run is a sweep that sends
// whatever is due. Guarantees:
//  - Exactly once: each guest × reminder × start time has one EventReminder row, and inserting it
//    is the claim — overlapping runs can't both send. Resend's idempotency key backs this up if a
//    run dies between sending and recording.
//  - Follows the event: rows are keyed on the start time, so moving the event re-arms its reminders.
//  - Never stale or redundant: guests who RSVP after a reminder's send time skip it (their
//    invitation just arrived); checked-in guests are skipped; overdue reminders past their grace
//    window are dropped (see REMINDER_SCHEDULE).
//  - Bounded: failed sends retry on later runs up to MAX_ATTEMPTS; each run stops at its time budget
//    and the next run picks up the rest.
import { Types } from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { EventSite } from '@/models/EventSite';
import { EventGuest } from '@/models/EventGuest';
import { EventReminder } from '@/models/EventReminder';
import {
  REMINDER_KINDS,
  REMINDER_SCHEDULE,
  reminderIsDue,
  reminderSendAt,
  type EventSiteView,
  type ReminderKind,
} from '@/lib/event-site';
import { guestEmailConfigProblem, sendInvitation, toEventView } from '@/lib/event-site-server';

const MAX_ATTEMPTS = 3;
/** Back-off before a failed send is retried (by a later run). */
const RETRY_AFTER_MS = 5 * 60_000;
/** A row still "sending" after this long belongs to a run that crashed; it may be reclaimed. */
const STALE_CLAIM_MS = 15 * 60_000;
/** Resend's default rate limit is 2 requests per second. */
const SEND_SPACING_MS = 550;
/** Consecutive failures that mean something systemic (bad key, provider outage) — stop the run. */
const FAILURE_BREAKER = 3;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type ReminderSweepResult = {
  ok: boolean;
  error?: string;
  dryRun: boolean;
  checkedEvents: number;
  batches: { slug: string; kind: ReminderKind; pending: number }[];
  sent: number;
  failed: number;
  skipped: number;
  /** Left for the next run because this one hit its time budget or the failure breaker. */
  deferred: number;
  wouldSend?: { slug: string; kind: ReminderKind; email: string }[];
};

type GuestRow = { _id: Types.ObjectId; firstName: string; lastName: string; email: string; token: string; code: string };

/** Claims one reminder for this run. False when another run owns it or it is finished. */
async function claim(eventId: string, guestId: Types.ObjectId, kind: ReminderKind, eventStartsAt: Date) {
  const key = { guestId, kind, eventStartsAt };
  const now = new Date();
  try {
    await EventReminder.create({ ...key, eventId, status: 'sending', attempts: 1, claimedAt: now });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  // Already has a row: take it over only for a retry or an abandoned claim.
  const retry = await EventReminder.findOneAndUpdate(
    {
      ...key,
      $or: [
        { status: 'failed', attempts: { $lt: MAX_ATTEMPTS }, claimedAt: { $lte: new Date(now.getTime() - RETRY_AFTER_MS) } },
        { status: 'sending', claimedAt: { $lte: new Date(now.getTime() - STALE_CLAIM_MS) } },
      ],
    },
    { $set: { status: 'sending', claimedAt: now }, $inc: { attempts: 1 } }
  );
  return Boolean(retry);
}

/** Guests of `event` still owed `kind`: RSVP'd before its send time, not checked in, not done. */
async function pendingGuests(event: EventSiteView, kind: ReminderKind): Promise<GuestRow[]> {
  const eventStartsAt = new Date(event.startsAt);
  const [guests, settled] = await Promise.all([
    EventGuest.find({ eventId: event.id, createdAt: { $lte: reminderSendAt(event, kind) }, checkedInAt: null })
      .select('firstName lastName email token code')
      .sort({ createdAt: 1 })
      .lean<GuestRow[]>(),
    EventReminder.find({
      eventId: event.id,
      kind,
      eventStartsAt,
      $or: [
        { status: 'sent' },
        { status: 'failed', attempts: { $gte: MAX_ATTEMPTS } },
        { status: 'sending', claimedAt: { $gt: new Date(Date.now() - STALE_CLAIM_MS) } },
      ],
    })
      .select('guestId')
      .lean<{ guestId: Types.ObjectId }[]>(),
  ]);
  const done = new Set(settled.map((r) => String(r.guestId)));
  return guests.filter((g) => !done.has(String(g._id)));
}

export async function runReminderSweep({
  now = new Date(),
  budgetMs = 45_000,
  dryRun = false,
}: { now?: Date; budgetMs?: number; dryRun?: boolean } = {}): Promise<ReminderSweepResult> {
  const started = Date.now();
  const result: ReminderSweepResult = {
    ok: true,
    dryRun,
    checkedEvents: 0,
    batches: [],
    sent: 0,
    failed: 0,
    skipped: 0,
    deferred: 0,
    ...(dryRun ? { wouldSend: [] } : {}),
  };

  const configProblem = guestEmailConfigProblem();
  if (configProblem && !dryRun) return { ...result, ok: false, error: configProblem };

  await connectDB();
  const longestLead = Math.max(...REMINDER_KINDS.map((k) => REMINDER_SCHEDULE[k].lead));
  const docs = await EventSite.find({
    rsvpMode: 'builtin',
    remindersEnabled: { $ne: false },
    startsAt: { $gt: now, $lte: new Date(now.getTime() + longestLead) },
  })
    .sort({ startsAt: 1 })
    .lean();
  result.checkedEvents = docs.length;

  // Nearest events first, and the 2h reminder before the 24h one — the most time-sensitive mail
  // goes out first if a run runs out of budget.
  const work: { event: EventSiteView; kind: ReminderKind }[] = [];
  for (const kind of [...REMINDER_KINDS].reverse()) {
    for (const doc of docs) {
      const event = toEventView(doc);
      if (reminderIsDue(event, kind, now)) work.push({ event, kind });
    }
  }

  let consecutiveFailures = 0;
  let sendsThisRun = 0;
  for (const { event, kind } of work) {
    const guests = await pendingGuests(event, kind);
    if (!guests.length) continue;
    result.batches.push({ slug: event.slug, kind, pending: guests.length });
    const eventStartsAt = new Date(event.startsAt);

    for (let i = 0; i < guests.length; i++) {
      const guest = guests[i];
      if (dryRun) {
        result.wouldSend!.push({ slug: event.slug, kind, email: guest.email });
        continue;
      }
      if (Date.now() - started > budgetMs || consecutiveFailures >= FAILURE_BREAKER) {
        result.deferred += guests.length - i;
        break;
      }
      if (!(await claim(event.id, guest._id, kind, eventStartsAt))) {
        result.skipped++;
        continue;
      }

      if (sendsThisRun++ > 0) await sleep(SEND_SPACING_MS);
      const sent = await sendInvitation(event, guest, {
        reminder: kind,
        now,
        idempotencyKey: `event-reminder/${guest._id}/${kind}/${eventStartsAt.getTime()}`,
      });
      const row = { guestId: guest._id, kind, eventStartsAt };
      if (sent.sent) {
        result.sent++;
        consecutiveFailures = 0;
        await EventReminder.updateOne(row, { $set: { status: 'sent', sentAt: new Date(), lastError: null } });
      } else {
        result.failed++;
        consecutiveFailures++;
        console.warn(`Event reminder failed (${event.slug}, ${kind}, ${guest.email}):`, sent.error);
        await EventReminder.updateOne(row, { $set: { status: 'failed', lastError: (sent.error ?? 'Unknown error').slice(0, 500) } });
      }
    }
  }

  if (consecutiveFailures >= FAILURE_BREAKER) {
    result.ok = false;
    result.error = `Stopped after ${FAILURE_BREAKER} failed sends in a row — check the email provider and the logs.`;
  }
  return result;
}

export type ReminderStatusView = {
  kind: ReminderKind;
  label: string;
  sendAt: string; // ISO
  sent: number;
  failed: number;
};

/** Per-reminder progress for the admin editor, for the event's current start time. */
export async function getReminderStatus(event: Pick<EventSiteView, 'id' | 'startsAt'>): Promise<ReminderStatusView[]> {
  await connectDB();
  const counts = await EventReminder.aggregate<{ _id: { kind: ReminderKind; status: string }; n: number }>([
    { $match: { eventId: new Types.ObjectId(event.id), eventStartsAt: new Date(event.startsAt) } },
    { $group: { _id: { kind: '$kind', status: '$status' }, n: { $sum: 1 } } },
  ]);
  const count = (kind: ReminderKind, status: string) => counts.find((c) => c._id.kind === kind && c._id.status === status)?.n ?? 0;
  return REMINDER_KINDS.map((kind) => ({
    kind,
    label: REMINDER_SCHEDULE[kind].label,
    sendAt: reminderSendAt(event, kind).toISOString(),
    sent: count(kind, 'sent'),
    failed: count(kind, 'failed'),
  }));
}
