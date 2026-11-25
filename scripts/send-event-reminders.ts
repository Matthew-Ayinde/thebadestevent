// Runs the automatic reminder sweep once, by hand — the same code /api/cron/event-reminders runs
// on a schedule (24h and 2h before each event; see lib/event-reminders.ts). Already-sent reminders
// are never repeated, so this is safe alongside the scheduler.
// Dry run by default; pass --send to actually send.
// Usage: node --env-file=.env.local --import tsx scripts/send-event-reminders.ts [--send]
import mongoose from 'mongoose';
import { runReminderSweep } from '@/lib/event-reminders';

const send = process.argv.includes('--send');

async function main() {
  const result = await runReminderSweep({ dryRun: !send, budgetMs: 10 * 60_000 });
  if (!result.batches.length) console.log(`Nothing due (${result.checkedEvents} event(s) in the next 24 hours).`);
  for (const b of result.batches) console.log(`/${b.slug} — ${b.kind} reminder: ${b.pending} guest(s) due`);
  for (const w of result.wouldSend ?? []) console.log(`  [dry run] would remind → ${w.email} (${w.kind}, /${w.slug})`);
  if (send) console.log(`Sent ${result.sent}, failed ${result.failed}, skipped ${result.skipped}, deferred ${result.deferred}.`);
  if (!result.ok) throw new Error(result.error);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
