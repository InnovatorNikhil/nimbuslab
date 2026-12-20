import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAuth } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { ensureDefaultsSeeded } from '@/lib/seedDefaults';
import { OSImageModel } from '@/models/OSImage';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAuth();
    await connectDB();
    await ensureDefaultsSeeded();

    const images = await OSImageModel.find().sort({ name: 1 }).lean();
    return jsonOk({
      images: images.map((img) => ({
        imageId: img.imageId,
        name: img.name,
        version: img.version,
        distribution: img.distribution,
        description: img.description,
        recommendedMinCpu: img.recommendedMinCpu,
        recommendedMinRam: img.recommendedMinRam,
        status: img.status,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
