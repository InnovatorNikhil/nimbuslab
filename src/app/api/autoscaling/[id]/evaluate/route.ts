import { NextRequest } from 'next/server';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAuth } from '@/lib/auth';
import { evaluateAutoScalingGroup } from '@/services/autoScalingService';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { observedAvgCpuPct?: number };
    // Prevent non-admin tenants from spoofing cluster CPU metrics
    const override =
      session.role === 'ADMIN' &&
      typeof body.observedAvgCpuPct === 'number' &&
      body.observedAvgCpuPct >= 0 &&
      body.observedAvgCpuPct <= 100
        ? body.observedAvgCpuPct
        : undefined;

    const result = await evaluateAutoScalingGroup(id, session, override);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
