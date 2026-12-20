import { NextRequest } from 'next/server';
import { AppError, handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAdmin, requireAuth } from '@/lib/auth';
import { updateHostPowerSchema } from '@/lib/validators';
import { listHostsWithSummary, setHostPowerStatus } from '@/services/hostService';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth();
    const { id } = await context.params;
    const { hosts } = await listHostsWithSummary();
    const host = hosts.find((h) => h.hostId === id);
    if (!host) {
      throw new AppError(`Host "${id}" not found.`, 404, 'HOST_NOT_FOUND');
    }
    return jsonOk({ host });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateHostPowerSchema.parse(body);
    const host = await setHostPowerStatus(id, parsed.powerStatus, admin);
    return jsonOk({ host });
  } catch (error) {
    return handleApiError(error);
  }
}
