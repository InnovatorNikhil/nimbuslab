import mongoose, { Schema, type Model, type Document } from 'mongoose';
import {
  SYSTEM_CONFIG,
  type PlacementPolicy,
  type VmLifecycleStatus,
} from '@/config/systemConfig';

export interface IVirtualMachine extends Document {
  _id: mongoose.Types.ObjectId;
  vmId: string;
  name: string;
  tenantId: mongoose.Types.ObjectId;
  hostId: string;
  osImageId: string;
  osImageName: string;
  cpu: number;
  ram: number;
  status: VmLifecycleStatus;
  placementPolicyUsed: PlacementPolicy;
  placementReason: string;
  autoScalingGroupId?: string | null;
  lastStartedAt: Date | null;
  lastStoppedAt: Date | null;
  terminatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const VirtualMachineSchema = new Schema<IVirtualMachine>(
  {
    vmId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 64 },
    tenantId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    hostId: { type: String, required: true, trim: true },
    osImageId: { type: String, required: true, trim: true },
    osImageName: { type: String, required: true, trim: true },
    cpu: {
      type: Number,
      required: true,
      min: SYSTEM_CONFIG.vmLimits.minCpu,
      max: SYSTEM_CONFIG.vmLimits.maxCpu,
    },
    ram: {
      type: Number,
      required: true,
      min: SYSTEM_CONFIG.vmLimits.minRamGb,
      max: SYSTEM_CONFIG.vmLimits.maxRamGb,
    },
    status: {
      type: String,
      enum: ['RUNNING', 'STOPPED', 'TERMINATED'],
      default: 'RUNNING',
      required: true,
    },
    placementPolicyUsed: {
      type: String,
      enum: ['BEST_FIT', 'FIRST_FIT'],
      required: true,
      default: SYSTEM_CONFIG.placement.defaultPolicy,
    },
    placementReason: { type: String, required: true, default: '' },
    autoScalingGroupId: { type: String, default: null },
    lastStartedAt: { type: Date, default: null },
    lastStoppedAt: { type: Date, default: null },
    terminatedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'virtual_machines' }
);

VirtualMachineSchema.index({ tenantId: 1, status: 1 });
VirtualMachineSchema.index({ hostId: 1, status: 1 });
VirtualMachineSchema.index({ createdAt: -1 });
VirtualMachineSchema.index({ autoScalingGroupId: 1 });

export const VirtualMachineModel: Model<IVirtualMachine> =
  mongoose.models.VirtualMachine ||
  mongoose.model<IVirtualMachine>('VirtualMachine', VirtualMachineSchema);
