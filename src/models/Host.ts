import mongoose, { Schema, type Model, type Document } from 'mongoose';
import { SYSTEM_CONFIG, type HostPowerStatus } from '@/config/systemConfig';

export interface IHost extends Document {
  _id: mongoose.Types.ObjectId;
  hostId: string;
  name: string;
  physicalCpuCores: number;
  cpuOvercommitRatio: number;
  virtualCpuCapacity: number;
  physicalRamGb: number;
  allocatedCpu: number;
  allocatedRam: number;
  powerStatus: HostPowerStatus;
  createdAt: Date;
  updatedAt: Date;
}

const HostSchema = new Schema<IHost>(
  {
    hostId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    physicalCpuCores: {
      type: Number,
      required: true,
      default: SYSTEM_CONFIG.infrastructure.host.physicalCpuCores,
    },
    cpuOvercommitRatio: {
      type: Number,
      required: true,
      default: SYSTEM_CONFIG.infrastructure.host.cpuOvercommitRatio,
    },
    virtualCpuCapacity: {
      type: Number,
      required: true,
      default: SYSTEM_CONFIG.infrastructure.host.virtualCpuCapacity,
    },
    physicalRamGb: {
      type: Number,
      required: true,
      default: SYSTEM_CONFIG.infrastructure.host.physicalRamGb,
    },
    allocatedCpu: { type: Number, required: true, default: 0, min: 0 },
    allocatedRam: { type: Number, required: true, default: 0, min: 0 },
    powerStatus: { type: String, enum: ['ON', 'OFF'], default: 'ON', required: true },
  },
  { timestamps: true, collection: 'hosts' }
);

HostSchema.index({ powerStatus: 1 });

export const HostModel: Model<IHost> =
  mongoose.models.Host || mongoose.model<IHost>('Host', HostSchema);
