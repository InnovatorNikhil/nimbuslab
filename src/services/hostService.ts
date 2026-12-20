import { safePercentage } from '@/lib/utils';
import { connectDB, sessionOptions, withTransaction } from '@/lib/db';
import { ensureDefaultsSeeded } from '@/lib/seedDefaults';
import { AppError } from '@/lib/apiResponse';
import { HostModel, type IHost } from '@/models/Host';
import { VirtualMachineModel } from '@/models/VirtualMachine';
import { recordEvent } from '@/services/eventService';
import { captureUtilisationSnapshots } from '@/services/snapshotService';
import type { AuthSession } from '@/lib/auth';
import type { HostPowerStatus } from '@/config/systemConfig';
import type { HostDTO, HostSummaryDTO } from '@/types';

export function toHostDTO(host: IHost | Omit<IHost, keyof Document>, runningVmCount = 0): HostDTO {
  const availableCpu = Math.max(0, host.virtualCpuCapacity - host.allocatedCpu);
  const availableRam = Math.max(0, host.physicalRamGb - host.allocatedRam);

  return {
    hostId: host.hostId,
    name: host.name,
    physicalCpuCores: host.physicalCpuCores,
    cpuOvercommitRatio: host.cpuOvercommitRatio,
    virtualCpuCapacity: host.virtualCpuCapacity,
    physicalRamGb: host.physicalRamGb,
    allocatedCpu: host.allocatedCpu,
    allocatedRam: host.allocatedRam,
    availableCpu,
    availableRam,
    cpuUtilisationPct: safePercentage(host.allocatedCpu, host.virtualCpuCapacity),
    ramUtilisationPct: safePercentage(host.allocatedRam, host.physicalRamGb),
    powerStatus: host.powerStatus,
    runningVmCount,
    createdAt: host.createdAt instanceof Date ? host.createdAt.toISOString() : String(host.createdAt),
    updatedAt: host.updatedAt instanceof Date ? host.updatedAt.toISOString() : String(host.updatedAt),
  };
}

export function buildHostSummary(hosts: HostDTO[]): HostSummaryDTO {
  const activeHosts = hosts.filter((h) => h.powerStatus === 'ON');
  const totalPhysicalCpu = hosts.reduce((s, h) => s + h.physicalCpuCores, 0);
  const totalVirtualCpu = hosts.reduce((s, h) => s + h.virtualCpuCapacity, 0);
  const usedVirtualCpu = hosts.reduce((s, h) => s + h.allocatedCpu, 0);
  const totalRamGb = hosts.reduce((s, h) => s + h.physicalRamGb, 0);
  const usedRamGb = hosts.reduce((s, h) => s + h.allocatedRam, 0);

  return {
    totalHosts: hosts.length,
    activeHosts: activeHosts.length,
    poweredOffHosts: hosts.length - activeHosts.length,
    totalPhysicalCpu,
    totalVirtualCpu,
    usedVirtualCpu,
    availableVirtualCpu: Math.max(0, totalVirtualCpu - usedVirtualCpu),
    cpuUtilisationPct: safePercentage(usedVirtualCpu, totalVirtualCpu),
    totalRamGb,
    usedRamGb,
    availableRamGb: Math.max(0, totalRamGb - usedRamGb),
    ramUtilisationPct: safePercentage(usedRamGb, totalRamGb),
  };
}

export async function listHostsWithSummary(): Promise<{
  hosts: HostDTO[];
  summary: HostSummaryDTO;
}> {
  await connectDB();
  await ensureDefaultsSeeded();

  const [rawHosts, runningCounts] = await Promise.all([
    HostModel.find().sort({ hostId: 1 }).lean(),
    VirtualMachineModel.aggregate<{ _id: string; count: number }>([
      { $match: { status: 'RUNNING' } },
      { $group: { _id: '$hostId', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(runningCounts.map((r) => [r._id, r.count]));
  const hosts = rawHosts.map((h) => toHostDTO(h as unknown as IHost, countMap.get(h.hostId) ?? 0));
  const summary = buildHostSummary(hosts);

  return { hosts, summary };
}

export async function setHostPowerStatus(
  hostId: string,
  powerStatus: HostPowerStatus,
  actor: AuthSession
): Promise<HostDTO> {
  await ensureDefaultsSeeded();

  const updated = await withTransaction(async (session) => {
    const host = await HostModel.findOne({ hostId }).session(session);
    if (!host) {
      throw new AppError(`Host "${hostId}" not found.`, 404, 'HOST_NOT_FOUND');
    }

    if (host.powerStatus === powerStatus) {
      return host;
    }

    if (powerStatus === 'OFF') {
      const runningCount = await VirtualMachineModel.countDocuments({
        hostId,
        status: 'RUNNING',
      }).session(session);

      if (runningCount > 0 || host.allocatedCpu > 0 || host.allocatedRam > 0) {
        throw new AppError(
          `Cannot power off ${hostId} while ${runningCount} VM(s) are still running. Migrate or stop them first.`,
          409,
          'HOST_HAS_RUNNING_VMS'
        );
      }
    }

    host.powerStatus = powerStatus;
    await host.save(sessionOptions(session));

    await recordEvent(
      {
        eventType: powerStatus === 'OFF' ? 'HOST_POWERED_OFF' : 'HOST_POWERED_ON',
        sourceHostId: hostId,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        message: `Host ${hostId} (${host.name}) powered ${powerStatus} by ${actor.email}.`,
        metadata: { powerStatus },
      },
      session ?? undefined
    );

    return host;
  });

  await captureUtilisationSnapshots('OPERATION').catch(() => undefined);
  const runningCount = await VirtualMachineModel.countDocuments({ hostId, status: 'RUNNING' });
  return toHostDTO(updated, runningCount);
}
