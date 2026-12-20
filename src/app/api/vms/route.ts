import { NextRequest } from 'next/server';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAuth } from '@/lib/auth';
import { createVmSchema } from '@/lib/validators';
import { createVm, listVmsForSession } from '@/services/vmService';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const { searchParams } = req.nextUrl;
    const vms = await listVmsForSession(session, {
      status: searchParams.get('status') ?? undefined,
      hostId: searchParams.get('hostId') ?? undefined,
      tenantId: searchParams.get('tenantId') ?? undefined,
    });
    return jsonOk({ vms });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const body = await req.json();
    const parsed = createVmSchema.parse(body);
    const result = await createVm(parsed, session);
    return jsonOk(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
