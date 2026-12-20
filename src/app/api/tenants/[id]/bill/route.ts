import mongoose from 'mongoose';
import { NextRequest } from 'next/server';
import { AppError, handleApiError, jsonOk } from '@/lib/apiResponse';
import { assertTenantOrAdmin, requireAuth } from '@/lib/auth';
import { getTenantBilling } from '@/services/billingService';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const resolvedTenantId = id === 'me' ? session.userId : id;

    if (!mongoose.Types.ObjectId.isValid(resolvedTenantId)) {
      throw new AppError('Invalid tenant ID format.', 400, 'INVALID_TENANT_ID');
    }

    assertTenantOrAdmin(session, resolvedTenantId);

    const billing = await getTenantBilling(resolvedTenantId);
    return jsonOk({ billing });
  } catch (error) {
    return handleApiError(error);
  }
}
