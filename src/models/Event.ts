import mongoose, { Schema, type Model, type Document } from 'mongoose';
import { EVENT_TYPES, type EventType } from '@/config/systemConfig';

export interface IEvent extends Document {
  _id: mongoose.Types.ObjectId;
  eventId: string;
  eventType: EventType;
  tenantId: mongoose.Types.ObjectId | null;
  vmId: string | null;
  sourceHostId: string | null;
  destinationHostId: string | null;
  actorId: mongoose.Types.ObjectId | null;
  actorEmail: string;
  actorRole: 'ADMIN' | 'TENANT' | 'SYSTEM';
  message: string;
  metadata: Record<string, unknown>;
  timestamp: Date;
}

const EventSchema = new Schema<IEvent>(
  {
    eventId: { type: String, required: true, unique: true, trim: true },
    eventType: { type: String, enum: EVENT_TYPES, required: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    vmId: { type: String, default: null },
    sourceHostId: { type: String, default: null },
    destinationHostId: { type: String, default: null },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorEmail: { type: String, required: true, default: 'system@nimbuslab.local' },
    actorRole: { type: String, enum: ['ADMIN', 'TENANT', 'SYSTEM'], required: true },
    message: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    timestamp: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false, collection: 'events' }
);

EventSchema.index({ vmId: 1, timestamp: 1 });
EventSchema.index({ tenantId: 1, timestamp: -1 });
EventSchema.index({ eventType: 1, timestamp: -1 });
EventSchema.index({ timestamp: -1 });

export const EventModel: Model<IEvent> =
  mongoose.models.Event || mongoose.model<IEvent>('Event', EventSchema);
