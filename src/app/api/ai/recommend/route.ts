import { NextRequest } from 'next/server';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAuth } from '@/lib/auth';
import { aiRecommendSchema } from '@/lib/validators';
import { recommendVmConfiguration } from '@/services/aiRecommendService';

export const dynamic = 'force-dynamic';

/**
 * Recommends an OS image, vCPU, and RAM configuration from natural language.
 * NEVER creates a VM automatically and NEVER bypasses resource validation.
 */
export async function POST(req: NextRequest) {
  try {
    await requireAuth();
    const body = await req.json();
    const parsed = aiRecommendSchema.parse(body);
    const recommendation = await recommendVmConfiguration(parsed.prompt);
    return jsonOk({ recommendation });
  } catch (error) {
    return handleApiError(error);
  }
}
