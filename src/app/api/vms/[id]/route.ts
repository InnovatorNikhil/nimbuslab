import { NextRequest } from 'next/server';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAdmin, requireAuth } from '@/lib/auth';
import { vmActionSchema } from '@/lib/validators';
import { calculateVmBillingFromEvents } from '@/services/billingService';
import { listEvents } from '@/services/eventService';
import { migrateVm } from '@/services/migrationService';
import { getVmByIdForSession, startVm, stopVm, terminateVm } from '@/services/vmService';
import { EventModel } from '@/models/Event';
import { VM_LIFECYCLE_BILLING_EVENTS } from '@/config/systemConfig';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const vm = await getVmByIdForSession(id, session);

    const [events, billingEvents] = await Promise.all([
      listEvents({ vmId: vm.vmId, limit: 50 }),
      EventModel.find({
        vmId: vm.vmId,
        eventType: { $in: VM_LIFECYCLE_BILLING_EVENTS },
      })
        .sort({ timestamp: 1, _id: 1 })
        .lean(),
    ]);

    const billing = calculateVmBillingFromEvents(
      {
        vmId: vm.vmId,
        vmName: vm.name,
        status: vm.status,
        cpu: vm.cpu,
        ram: vm.ram,
      },
      billingEvents.map((e) => ({
        eventId: e.eventId,
        eventType: e.eventType,
        vmId: e.vmId ?? vm.vmId,
        timestamp: e.timestamp,
        metadata: (e.metadata as Record<string, unknown>) ?? {},
      }))
    );

    return jsonOk({ vm, events, billing });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = vmActionSchema.parse(body);

    switch (parsed.action) {
      case 'start': {
        const result = await startVm(id, session);
        return jsonOk(result);
      }
      case 'stop': {
        const vm = await stopVm(id, session);
        return jsonOk({ vm });
      }
      case 'terminate': {
        const vm = await terminateVm(id, session);
        return jsonOk({ vm });
      }
      case 'migrate': {
        const admin = await requireAdmin();
        const result = await migrateVm(id, parsed.destinationHostId, admin);
        return jsonOk(result);
      }
    }
  } catch (error) {
    return handleApiError(error);
  }
}
