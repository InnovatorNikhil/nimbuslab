import { NextRequest } from 'next/server';
import { SYSTEM_CONFIG } from '@/config/systemConfig';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAdmin, requireAuth } from '@/lib/auth';
import { updateSettingsSchema } from '@/lib/validators';
import { getSystemSettings, updateSystemSettings } from '@/services/settingsService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAuth();
    const settings = await getSystemSettings();
    return jsonOk({
      settings,
      infrastructure: {
        physicalHostCount: SYSTEM_CONFIG.infrastructure.physicalHostCount,
        physicalCpuCoresPerHost: SYSTEM_CONFIG.infrastructure.host.physicalCpuCores,
        cpuOvercommitRatio: SYSTEM_CONFIG.infrastructure.host.cpuOvercommitRatio,
        virtualCpuCapacityPerHost: SYSTEM_CONFIG.infrastructure.host.virtualCpuCapacity,
        physicalRamGbPerHost: SYSTEM_CONFIG.infrastructure.host.physicalRamGb,
        ramOvercommitEnabled: SYSTEM_CONFIG.infrastructure.host.ramOvercommitEnabled,
        availablePolicies: SYSTEM_CONFIG.placement.availablePolicies,
        cpuCostPerVcpuHour: SYSTEM_CONFIG.billing.cpuPerVcpuHour,
        ramCostPerGbHour: SYSTEM_CONFIG.billing.ramPerGbHour,
        currencySymbol: SYSTEM_CONFIG.billing.currencySymbol,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = updateSettingsSchema.parse(body);
    const settings = await updateSystemSettings(parsed, admin);
    return jsonOk({ settings });
  } catch (error) {
    return handleApiError(error);
  }
}
