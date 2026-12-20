import { NextRequest } from 'next/server';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAdmin } from '@/lib/auth';
import { getUtilisationHeatmap } from '@/services/snapshotService';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const rawLimit = Number(req.nextUrl.searchParams.get('limit') || '20');
    const limit = Number.isFinite(rawLimit) ? Math.min(48, Math.max(4, Math.round(rawLimit))) : 20;
    const data = await getUtilisationHeatmap(limit);
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error);
  }
}
