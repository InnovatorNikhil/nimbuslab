import mongoose, { Schema, type Model, type Document } from 'mongoose';
import { SETTINGS_KEY, SYSTEM_CONFIG, type PlacementPolicy } from '@/config/systemConfig';

export interface ISystemSettings extends Document {
  _id: mongoose.Types.ObjectId;
  key: string;
  placementPolicy: PlacementPolicy;
  autoMigrateOnStart: boolean;
  cpuCostPerVcpuHour: number;
  ramCostPerGbHour: number;
  updatedBy: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const SystemSettingsSchema = new Schema<ISystemSettings>(
  {
    key: { type: String, required: true, unique: true, default: SETTINGS_KEY },
    placementPolicy: {
      type: String,
      enum: ['BEST_FIT', 'FIRST_FIT'],
      required: true,
      default: SYSTEM_CONFIG.placement.defaultPolicy,
    },
    autoMigrateOnStart: {
      type: Boolean,
      required: true,
      default: SYSTEM_CONFIG.placement.defaultAutoMigrateOnStart,
    },
    cpuCostPerVcpuHour: {
      type: Number,
      required: true,
      default: SYSTEM_CONFIG.billing.cpuPerVcpuHour,
    },
    ramCostPerGbHour: {
      type: Number,
      required: true,
      default: SYSTEM_CONFIG.billing.ramPerGbHour,
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, collection: 'system_settings' }
);

export const SystemSettingsModel: Model<ISystemSettings> =
  mongoose.models.SystemSettings ||
  mongoose.model<ISystemSettings>('SystemSettings', SystemSettingsSchema);
