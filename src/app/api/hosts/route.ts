import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAuth } from '@/lib/auth';
import { listHostsWithSummary } from '@/services/hostService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAuth();
    const data = await listHostsWithSummary();
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error);
  }
}
