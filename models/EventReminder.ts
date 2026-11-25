import mongoose, { Schema, Document, type Model, type Types } from 'mongoose';
import { REMINDER_KINDS, type ReminderKind } from '@/lib/event-site';

export const REMINDER_STATUSES = ['sending', 'sent', 'failed'] as const;
export type ReminderStatus = (typeof REMINDER_STATUSES)[number];

/**
 * One row per guest × reminder × event start time — the ledger that makes reminders exactly-once.
 * Inserting the row is the claim (the unique index rejects a second sender), and keying on the
 * start time means moving the event re-arms every reminder for the new time.
 */
export interface IEventReminder extends Document {
  _id: Types.ObjectId;
  eventId: Types.ObjectId;
  guestId: Types.ObjectId;
  kind: ReminderKind;
  eventStartsAt: Date;
  status: ReminderStatus;
  attempts: number;
  claimedAt: Date;
  sentAt: Date | null;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const EventReminderSchema = new Schema<IEventReminder>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'EventSite', required: true },
    guestId: { type: Schema.Types.ObjectId, ref: 'MedallionGuest', required: true },
    kind: { type: String, enum: REMINDER_KINDS, required: true },
    eventStartsAt: { type: Date, required: true },
    status: { type: String, enum: REMINDER_STATUSES, required: true },
    attempts: { type: Number, default: 1 },
    claimedAt: { type: Date, required: true },
    sentAt: { type: Date, default: null },
    lastError: { type: String, default: null },
  },
  { timestamps: true }
);

EventReminderSchema.index({ guestId: 1, kind: 1, eventStartsAt: 1 }, { unique: true });
EventReminderSchema.index({ eventId: 1, kind: 1, eventStartsAt: 1, status: 1 });

export const EventReminder: Model<IEventReminder> =
  (mongoose.models.EventReminder as Model<IEventReminder>) ||
  mongoose.model<IEventReminder>('EventReminder', EventReminderSchema);
