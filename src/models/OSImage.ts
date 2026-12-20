import mongoose, { Schema, type Model, type Document } from 'mongoose';

export interface IOSImage extends Document {
  _id: mongoose.Types.ObjectId;
  imageId: string;
  name: string;
  version: string;
  distribution: string;
  description: string;
  recommendedMinCpu: number;
  recommendedMinRam: number;
  status: 'ACTIVE' | 'DEPRECATED';
  createdAt: Date;
  updatedAt: Date;
}

const OSImageSchema = new Schema<IOSImage>(
  {
    imageId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    version: { type: String, required: true, trim: true },
    distribution: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    recommendedMinCpu: { type: Number, required: true, default: 1, min: 1 },
    recommendedMinRam: { type: Number, required: true, default: 2, min: 1 },
    status: { type: String, enum: ['ACTIVE', 'DEPRECATED'], default: 'ACTIVE', required: true },
  },
  { timestamps: true, collection: 'os_images' }
);

OSImageSchema.index({ status: 1 });

export const OSImageModel: Model<IOSImage> =
  mongoose.models.OSImage || mongoose.model<IOSImage>('OSImage', OSImageSchema);
