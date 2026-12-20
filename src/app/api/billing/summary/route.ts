import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAdmin } from '@/lib/auth';
import { getPlatformBillingSummary } from '@/services/billingService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
    const summary = await getPlatformBillingSummary();
    return jsonOk(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
