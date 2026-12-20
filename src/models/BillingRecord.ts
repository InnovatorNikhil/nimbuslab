import mongoose, { Schema, type Model, type Document } from 'mongoose';

export interface IBillingRecord extends Document {
  _id: mongoose.Types.ObjectId;
  recordId: string;
  tenantId: mongoose.Types.ObjectId;
  vmId: string;
  vmName: string;
  startEventId: string;
  endEventId: string;
  startedAt: Date;
  endedAt: Date;
  durationHours: number;
  cpuAllocated: number;
  ramAllocated: number;
  cpuRate: number;
  ramRate: number;
  cpuCharge: number;
  ramCharge: number;
  totalCharge: number;
  createdAt: Date;
  updatedAt: Date;
}

const BillingRecordSchema = new Schema<IBillingRecord>(
  {
    recordId: { type: String, required: true, unique: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    vmId: { type: String, required: true },
    vmName: { type: String, required: true },
    // Unique startEventId guarantees zero double-counting of any running interval
    startEventId: { type: String, required: true, unique: true },
    endEventId: { type: String, required: true },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, required: true },
    durationHours: { type: Number, required: true, min: 0 },
    cpuAllocated: { type: Number, required: true, min: 1 },
    ramAllocated: { type: Number, required: true, min: 1 },
    cpuRate: { type: Number, required: true, min: 0 },
    ramRate: { type: Number, required: true, min: 0 },
    cpuCharge: { type: Number, required: true, min: 0 },
    ramCharge: { type: Number, required: true, min: 0 },
    totalCharge: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, collection: 'billing_records' }
);

BillingRecordSchema.index({ tenantId: 1, startedAt: -1 });
BillingRecordSchema.index({ vmId: 1, startedAt: 1 });

export const BillingRecordModel: Model<IBillingRecord> =
  mongoose.models.BillingRecord ||
  mongoose.model<IBillingRecord>('BillingRecord', BillingRecordSchema);
