import mongoose from 'mongoose';
import { SETTINGS_KEY, SYSTEM_CONFIG, type PlacementPolicy } from '@/config/systemConfig';
import { connectDB } from '@/lib/db';
import { ensureDefaultsSeeded } from '@/lib/seedDefaults';
import { SystemSettingsModel } from '@/models/SystemSettings';
import { recordEvent } from '@/services/eventService';
import type { AuthSession } from '@/lib/auth';
import type { SystemSettingsDTO } from '@/types';

export async function getSystemSettings(): Promise<SystemSettingsDTO> {
  await connectDB();
  await ensureDefaultsSeeded();

  const settings = await SystemSettingsModel.findOne({ key: SETTINGS_KEY }).lean();
  if (!settings) {
    return {
      placementPolicy: SYSTEM_CONFIG.placement.defaultPolicy,
      autoMigrateOnStart: SYSTEM_CONFIG.placement.defaultAutoMigrateOnStart,
      cpuCostPerVcpuHour: SYSTEM_CONFIG.billing.cpuPerVcpuHour,
      ramCostPerGbHour: SYSTEM_CONFIG.billing.ramPerGbHour,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    placementPolicy: settings.placementPolicy,
    autoMigrateOnStart: settings.autoMigrateOnStart,
    cpuCostPerVcpuHour: SYSTEM_CONFIG.billing.cpuPerVcpuHour,
    ramCostPerGbHour: SYSTEM_CONFIG.billing.ramPerGbHour,
    updatedAt: settings.updatedAt.toISOString(),
  };
}

export async function updateSystemSettings(
  updates: { placementPolicy?: PlacementPolicy; autoMigrateOnStart?: boolean },
  actor: AuthSession
): Promise<SystemSettingsDTO> {
  await connectDB();
  await ensureDefaultsSeeded();

  const current = await SystemSettingsModel.findOne({ key: SETTINGS_KEY });
  if (!current) {
    throw new Error('Global system settings record is missing.');
  }

  const previousPolicy = current.placementPolicy;
  if (updates.placementPolicy) {
    current.placementPolicy = updates.placementPolicy;
  }
  if (typeof updates.autoMigrateOnStart === 'boolean') {
    current.autoMigrateOnStart = updates.autoMigrateOnStart;
  }
  current.updatedBy = new mongoose.Types.ObjectId(actor.userId);
  await current.save();

  if (updates.placementPolicy && updates.placementPolicy !== previousPolicy) {
    await recordEvent({
      eventType: 'PLACEMENT_POLICY_CHANGED',
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      message: `Placement policy changed from ${previousPolicy} to ${updates.placementPolicy} by ${actor.email}.`,
      metadata: {
        previousPolicy,
        newPolicy: updates.placementPolicy,
      },
    });
  }

  return {
    placementPolicy: current.placementPolicy,
    autoMigrateOnStart: current.autoMigrateOnStart,
    cpuCostPerVcpuHour: SYSTEM_CONFIG.billing.cpuPerVcpuHour,
    ramCostPerGbHour: SYSTEM_CONFIG.billing.ramPerGbHour,
    updatedAt: current.updatedAt.toISOString(),
  };
}
