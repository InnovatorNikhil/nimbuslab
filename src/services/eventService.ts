import mongoose from 'mongoose';
import type { EventType } from '@/config/systemConfig';
import { AppError } from '@/lib/apiResponse';
import { connectDB } from '@/lib/db';
import { generateShortId } from '@/lib/utils';
import { EventModel, type IEvent } from '@/models/Event';
import { UserModel } from '@/models/User';
import type { EventDTO } from '@/types';

export interface RecordEventInput {
  eventType: EventType;
  tenantId?: string | mongoose.Types.ObjectId | null;
  vmId?: string | null;
  sourceHostId?: string | null;
  destinationHostId?: string | null;
  actorId?: string | mongoose.Types.ObjectId | null;
  actorEmail: string;
  actorRole: 'ADMIN' | 'TENANT' | 'SYSTEM';
  message: string;
  metadata?: Record<string, unknown>;
  timestamp?: Date;
}

export async function recordEvent(
  input: RecordEventInput,
  session?: mongoose.ClientSession
): Promise<IEvent> {
  const payload = {
    eventId: generateShortId('evt'),
    eventType: input.eventType,
    tenantId: input.tenantId ? new mongoose.Types.ObjectId(String(input.tenantId)) : null,
    vmId: input.vmId ?? null,
    sourceHostId: input.sourceHostId ?? null,
    destinationHostId: input.destinationHostId ?? null,
    actorId: input.actorId ? new mongoose.Types.ObjectId(String(input.actorId)) : null,
    actorEmail: input.actorEmail,
    actorRole: input.actorRole,
    message: input.message,
    metadata: input.metadata ?? {},
    timestamp: input.timestamp ?? new Date(),
  };

  if (session) {
    const [created] = await EventModel.create([payload], { session });
    return created;
  }

  return EventModel.create(payload);
}

export interface ListEventsOptions {
  eventType?: EventType;
  vmId?: string;
  hostId?: string;
  tenantId?: string;
  limit?: number;
}

export async function listEvents(options: ListEventsOptions = {}): Promise<EventDTO[]> {
  await connectDB();

  const filter: Record<string, unknown> = {};
  if (options.eventType) filter.eventType = options.eventType;
  if (options.vmId) filter.vmId = options.vmId;
  if (options.tenantId) {
    if (!mongoose.Types.ObjectId.isValid(options.tenantId)) {
      throw new AppError('Invalid tenant ID format.', 400, 'INVALID_TENANT_ID');
    }
    filter.tenantId = new mongoose.Types.ObjectId(options.tenantId);
  }
  if (options.hostId) {
    filter.$or = [{ sourceHostId: options.hostId }, { destinationHostId: options.hostId }];
  }

  const limit = Math.min(200, Math.max(1, options.limit ?? 50));
  const events = await EventModel.find(filter).sort({ timestamp: -1, _id: -1 }).limit(limit).lean();

  const tenantIds = Array.from(
    new Set(events.map((e) => e.tenantId?.toString()).filter((x): x is string => Boolean(x)))
  );
  const users =
    tenantIds.length > 0
      ? await UserModel.find({ _id: { $in: tenantIds } })
          .select('_id name')
          .lean()
      : [];
  const nameMap = new Map(users.map((u) => [u._id.toString(), u.name]));

  return events.map((e) => ({
    eventId: e.eventId,
    eventType: e.eventType,
    tenantId: e.tenantId ? e.tenantId.toString() : null,
    tenantName: e.tenantId ? (nameMap.get(e.tenantId.toString()) ?? null) : null,
    vmId: e.vmId,
    sourceHostId: e.sourceHostId,
    destinationHostId: e.destinationHostId,
    actorId: e.actorId ? e.actorId.toString() : null,
    actorEmail: e.actorEmail,
    actorRole: e.actorRole,
    message: e.message,
    metadata: (e.metadata as Record<string, unknown>) ?? {},
    timestamp: e.timestamp.toISOString(),
  }));
}
