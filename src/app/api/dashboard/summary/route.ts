import mongoose from 'mongoose';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAuth } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { ensureDefaultsSeeded } from '@/lib/seedDefaults';
import { UserModel } from '@/models/User';
import { VirtualMachineModel } from '@/models/VirtualMachine';
import { getPlatformBillingSummary, getTenantBilling } from '@/services/billingService';
import { listEvents } from '@/services/eventService';
import { listHostsWithSummary } from '@/services/hostService';
import { getSystemSettings } from '@/services/settingsService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await requireAuth();
    await connectDB();
    await ensureDefaultsSeeded();

    if (session.role === 'ADMIN') {
      const [{ hosts, summary: hostSummary }, allVms, totalTenants, billing, settings, recentEvents] =
        await Promise.all([
          listHostsWithSummary(),
          VirtualMachineModel.find().select('status hostId cpu ram osImageName').lean(),
          UserModel.countDocuments({ role: 'TENANT' }),
          getPlatformBillingSummary(),
          getSystemSettings(),
          listEvents({ limit: 10 }),
        ]);

      const runningVms = allVms.filter((v) => v.status === 'RUNNING').length;
      const stoppedVms = allVms.filter((v) => v.status === 'STOPPED').length;
      const terminatedVms = allVms.filter((v) => v.status === 'TERMINATED').length;

      const hostDistribution = hosts.map((h) => ({
        hostId: h.hostId,
        name: h.name,
        powerStatus: h.powerStatus,
        allocatedCpu: h.allocatedCpu,
        availableCpu: h.availableCpu,
        cpuCapacity: h.virtualCpuCapacity,
        allocatedRam: h.allocatedRam,
        availableRam: h.availableRam,
        ramCapacity: h.physicalRamGb,
        cpuUtilisationPct: h.cpuUtilisationPct,
        ramUtilisationPct: h.ramUtilisationPct,
        runningVms: allVms.filter((v) => v.hostId === h.hostId && v.status === 'RUNNING').length,
      }));

      return jsonOk({
        role: 'ADMIN',
        kpis: {
          totalHosts: hostSummary.totalHosts,
          activeHosts: hostSummary.activeHosts,
          poweredOffHosts: hostSummary.poweredOffHosts,
          runningVms,
          stoppedVms,
          terminatedVms,
          totalTenants,
          cpuUtilisationPct: hostSummary.cpuUtilisationPct,
          ramUtilisationPct: hostSummary.ramUtilisationPct,
          usedVirtualCpu: hostSummary.usedVirtualCpu,
          totalVirtualCpu: hostSummary.totalVirtualCpu,
          usedRamGb: hostSummary.usedRamGb,
          totalRamGb: hostSummary.totalRamGb,
          totalRevenue: billing.totalRevenue,
          totalCpuCharges: billing.totalCpuCharges,
          totalRamCharges: billing.totalRamCharges,
          activePlacementPolicy: settings.placementPolicy,
        },
        hostDistribution,
        vmStatusDistribution: [
          { name: 'Running', value: runningVms },
          { name: 'Stopped', value: stoppedVms },
          { name: 'Terminated', value: terminatedVms },
        ],
        recentEvents,
      });
    }

    // Tenant / Student scoped dashboard summary
    const tenantOid = new mongoose.Types.ObjectId(session.userId);
    const [vms, billing, recentEvents, settings] = await Promise.all([
      VirtualMachineModel.find({ tenantId: tenantOid }).lean(),
      getTenantBilling(session.userId),
      listEvents({ tenantId: session.userId, limit: 8 }),
      getSystemSettings(),
    ]);

    const runningVms = vms.filter((v) => v.status === 'RUNNING');
    const stoppedVms = vms.filter((v) => v.status === 'STOPPED');
    const terminatedVms = vms.filter((v) => v.status === 'TERMINATED');

    return jsonOk({
      role: 'TENANT',
      kpis: {
        totalVms: vms.length,
        runningVms: runningVms.length,
        stoppedVms: stoppedVms.length,
        terminatedVms: terminatedVms.length,
        currentBill: billing.totalAmount,
        cpuCharge: billing.cpuCharge,
        ramCharge: billing.ramCharge,
        runningHours: billing.runningHours,
        allocatedCpu: runningVms.reduce((s, v) => s + v.cpu, 0),
        allocatedRam: runningVms.reduce((s, v) => s + v.ram, 0),
        activePlacementPolicy: settings.placementPolicy,
      },
      recentEvents,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
