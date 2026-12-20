import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAdmin, toSafeUserDTO } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { UserModel } from '@/models/User';
import { VirtualMachineModel } from '@/models/VirtualMachine';
import { getTenantBilling } from '@/services/billingService';
import type { TenantDirectoryItemDTO } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
    await connectDB();

    const users = await UserModel.find({ role: 'TENANT' }).sort({ createdAt: -1 });
    const allVms = await VirtualMachineModel.find().lean();

    const vmsByTenant = new Map<string, typeof allVms>();
    for (const vm of allVms) {
      const key = vm.tenantId.toString();
      const list = vmsByTenant.get(key) ?? [];
      list.push(vm);
      vmsByTenant.set(key, list);
    }

    const now = new Date();
    const tenants: TenantDirectoryItemDTO[] = await Promise.all(
      users.map(async (u) => {
        const tenantVms = vmsByTenant.get(u._id.toString()) ?? [];
        const runningVms = tenantVms.filter((v) => v.status === 'RUNNING');
        const billing = await getTenantBilling(u._id.toString(), now);

        return {
          ...toSafeUserDTO(u),
          totalVms: tenantVms.length,
          runningVms: runningVms.length,
          stoppedVms: tenantVms.filter((v) => v.status === 'STOPPED').length,
          terminatedVms: tenantVms.filter((v) => v.status === 'TERMINATED').length,
          allocatedCpu: runningVms.reduce((s, v) => s + v.cpu, 0),
          allocatedRam: runningVms.reduce((s, v) => s + v.ram, 0),
          totalBill: billing.totalAmount,
        };
      })
    );

    return jsonOk({ tenants });
  } catch (error) {
    return handleApiError(error);
  }
}
