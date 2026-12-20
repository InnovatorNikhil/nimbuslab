import mongoose, { Schema, type Model, type Document } from 'mongoose';
import type { HostPowerStatus } from '@/config/systemConfig';

export interface IUtilisationSnapshot extends Document {
  _id: mongoose.Types.ObjectId;
  hostId: string;
  allocatedCpu: number;
  virtualCpuCapacity: number;
  cpuUtilisationPct: number;
  allocatedRam: number;
  physicalRamGb: number;
  ramUtilisationPct: number;
  runningVmCount: number;
  powerStatus: HostPowerStatus;
  source: 'OPERATION' | 'MANUAL' | 'CRON';
  timestamp: Date;
}

const UtilisationSnapshotSchema = new Schema<IUtilisationSnapshot>(
  {
    hostId: { type: String, required: true },
    allocatedCpu: { type: Number, required: true, min: 0 },
    virtualCpuCapacity: { type: Number, required: true, min: 1 },
    cpuUtilisationPct: { type: Number, required: true, min: 0, max: 100 },
    allocatedRam: { type: Number, required: true, min: 0 },
    physicalRamGb: { type: Number, required: true, min: 1 },
    ramUtilisationPct: { type: Number, required: true, min: 0, max: 100 },
    runningVmCount: { type: Number, required: true, min: 0 },
    powerStatus: { type: String, enum: ['ON', 'OFF'], required: true },
    source: { type: String, enum: ['OPERATION', 'MANUAL', 'CRON'], default: 'OPERATION' },
    timestamp: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false, collection: 'utilisation_snapshots' }
);

UtilisationSnapshotSchema.index({ hostId: 1, timestamp: -1 });
UtilisationSnapshotSchema.index({ timestamp: -1 });

export const UtilisationSnapshotModel: Model<IUtilisationSnapshot> =
  mongoose.models.UtilisationSnapshot ||
  mongoose.model<IUtilisationSnapshot>('UtilisationSnapshot', UtilisationSnapshotSchema);
