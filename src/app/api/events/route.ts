import { NextRequest } from 'next/server';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAuth } from '@/lib/auth';
import { eventFilterSchema } from '@/lib/validators';
import { listEvents } from '@/services/eventService';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const { searchParams } = req.nextUrl;

    const parsed = eventFilterSchema.parse({
      eventType: searchParams.get('eventType') || undefined,
      vmId: searchParams.get('vmId') || undefined,
      hostId: searchParams.get('hostId') || undefined,
      tenantId: searchParams.get('tenantId') || undefined,
      limit: searchParams.get('limit') || 50,
    });

    // Strict tenant isolation: TENANT can only view their own events
    const events = await listEvents({
      eventType: parsed.eventType,
      vmId: parsed.vmId,
      hostId: parsed.hostId,
      tenantId: session.role === 'ADMIN' ? parsed.tenantId : session.userId,
      limit: parsed.limit,
    });

    return jsonOk({ events });
  } catch (error) {
    return handleApiError(error);
  }
}
