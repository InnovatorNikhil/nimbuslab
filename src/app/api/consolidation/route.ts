import { NextRequest } from 'next/server';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAdmin } from '@/lib/auth';
import { consolidationSchema } from '@/lib/validators';
import { runConsolidation } from '@/services/consolidationService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await req.json().catch(() => ({ dryRun: true }));
    const parsed = consolidationSchema.parse(body);
    const result = await runConsolidation(parsed.dryRun, admin);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
