import mongoose, { Schema, type Model, type Document } from 'mongoose';
import { SYSTEM_CONFIG } from '@/config/systemConfig';

export interface IAutoScalingGroup extends Document {
  _id: mongoose.Types.ObjectId;
  groupId: string;
  name: string;
  ownerId: mongoose.Types.ObjectId;
  osImageId: string;
  cpuPerInstance: number;
  ramPerInstance: number;
  cpuThresholdPct: number;
  minInstances: number;
  maxInstances: number;
  cooldownSeconds: number;
  status: 'ACTIVE' | 'PAUSED';
  lastTriggeredAt: Date | null;
  lastEvaluatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const AutoScalingGroupSchema = new Schema<IAutoScalingGroup>(
  {
    groupId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 64 },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    osImageId: { type: String, required: true, trim: true },
    cpuPerInstance: { type: Number, required: true, min: 1, max: SYSTEM_CONFIG.vmLimits.maxCpu },
    ramPerInstance: { type: Number, required: true, min: 1, max: SYSTEM_CONFIG.vmLimits.maxRamGb },
    cpuThresholdPct: {
      type: Number,
      required: true,
      default: SYSTEM_CONFIG.autoScaling.defaultCpuThresholdPct,
      min: SYSTEM_CONFIG.autoScaling.minCpuThresholdPct,
      max: SYSTEM_CONFIG.autoScaling.maxCpuThresholdPct,
    },
    minInstances: { type: Number, required: true, default: 1, min: 1 },
    maxInstances: {
      type: Number,
      required: true,
      default: SYSTEM_CONFIG.autoScaling.defaultMaxInstances,
      min: 1,
    },
    cooldownSeconds: {
      type: Number,
      required: true,
      default: SYSTEM_CONFIG.autoScaling.defaultCooldownSeconds,
      min: 10,
    },
    status: { type: String, enum: ['ACTIVE', 'PAUSED'], default: 'ACTIVE', required: true },
    lastTriggeredAt: { type: Date, default: null },
    lastEvaluatedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'auto_scaling_groups' }
);

AutoScalingGroupSchema.index({ ownerId: 1 });
AutoScalingGroupSchema.index({ status: 1 });

export const AutoScalingGroupModel: Model<IAutoScalingGroup> =
  mongoose.models.AutoScalingGroup ||
  mongoose.model<IAutoScalingGroup>('AutoScalingGroup', AutoScalingGroupSchema);
