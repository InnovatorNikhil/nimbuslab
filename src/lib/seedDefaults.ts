import { SETTINGS_KEY, SYSTEM_CONFIG } from '@/config/systemConfig';
import { connectDB } from '@/lib/db';
import { HostModel } from '@/models/Host';
import { OSImageModel } from '@/models/OSImage';
import { SystemSettingsModel } from '@/models/SystemSettings';

declare global {
  var __nimbusSeedPromise: Promise<void> | undefined;
}

/**
 * Idempotently seeds the 4 physical hosts, OS image catalogue, and global settings.
 * Uses $setOnInsert so existing production data (allocations, power status, policy)
 * is NEVER overwritten or reset.
 */
export async function ensureDefaultsSeeded(): Promise<void> {
  if (!global.__nimbusSeedPromise) {
    global.__nimbusSeedPromise = runIdempotentSeed().catch((err) => {
      global.__nimbusSeedPromise = undefined;
      throw err;
    });
  }
  return global.__nimbusSeedPromise;
}

async function runIdempotentSeed(): Promise<void> {
  await connectDB();

  const { host: hostSpec } = SYSTEM_CONFIG.infrastructure;

  // 1. Seed exactly 4 initial physical hosts idempotently
  await HostModel.bulkWrite(
    SYSTEM_CONFIG.initialHosts.map((h) => ({
      updateOne: {
        filter: { hostId: h.hostId },
        update: {
          $setOnInsert: {
            hostId: h.hostId,
            name: h.name,
            physicalCpuCores: hostSpec.physicalCpuCores,
            cpuOvercommitRatio: hostSpec.cpuOvercommitRatio,
            virtualCpuCapacity: hostSpec.virtualCpuCapacity,
            physicalRamGb: hostSpec.physicalRamGb,
            allocatedCpu: 0,
            allocatedRam: 0,
            powerStatus: 'ON',
          },
        },
        upsert: true,
      },
    }))
  );

  // 2. Seed OS image catalogue idempotently
  await OSImageModel.bulkWrite(
    SYSTEM_CONFIG.initialOsImages.map((img) => ({
      updateOne: {
        filter: { imageId: img.imageId },
        update: {
          $setOnInsert: {
            imageId: img.imageId,
            name: img.name,
            version: img.version,
            distribution: img.distribution,
            description: img.description,
            recommendedMinCpu: img.recommendedMinCpu,
            recommendedMinRam: img.recommendedMinRam,
            status: img.status,
          },
        },
        upsert: true,
      },
    }))
  );

  // 3. Seed global SystemSettings singleton idempotently
  await SystemSettingsModel.updateOne(
    { key: SETTINGS_KEY },
    {
      $setOnInsert: {
        key: SETTINGS_KEY,
        placementPolicy: SYSTEM_CONFIG.placement.defaultPolicy,
        autoMigrateOnStart: SYSTEM_CONFIG.placement.defaultAutoMigrateOnStart,
        cpuCostPerVcpuHour: SYSTEM_CONFIG.billing.cpuPerVcpuHour,
        ramCostPerGbHour: SYSTEM_CONFIG.billing.ramPerGbHour,
        updatedBy: null,
      },
    },
    { upsert: true }
  );
}
