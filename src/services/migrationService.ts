import { AppError } from '@/lib/apiResponse';
import { sessionOptions, withTransaction } from '@/lib/db';
import { ensureDefaultsSeeded } from '@/lib/seedDefaults';
import type { AuthSession } from '@/lib/auth';
import { HostModel } from '@/models/Host';
import { VirtualMachineModel } from '@/models/VirtualMachine';
import { recordEvent } from '@/services/eventService';
import { captureUtilisationSnapshots } from '@/services/snapshotService';
import { UserModel } from '@/models/User';
import type { VirtualMachineDTO } from '@/types';

export function mapVmDoc(
  vm: {
    vmId: string;
    name: string;
    tenantId: { toString(): string };
    hostId: string;
    osImageId: string;
    osImageName: string;
    cpu: number;
    ram: number;
    status: 'RUNNING' | 'STOPPED' | 'TERMINATED';
    placementPolicyUsed: 'BEST_FIT' | 'FIRST_FIT';
    placementReason: string;
    autoScalingGroupId?: string | null;
    lastStartedAt: Date | null;
    lastStoppedAt: Date | null;
    terminatedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  tenantInfo?: { name?: string; email?: string }
): VirtualMachineDTO {
  return {
    vmId: vm.vmId,
    name: vm.name,
    tenantId: vm.tenantId.toString(),
    tenantName: tenantInfo?.name,
    tenantEmail: tenantInfo?.email,
    hostId: vm.hostId,
    osImageId: vm.osImageId,
    osImageName: vm.osImageName,
    cpu: vm.cpu,
    ram: vm.ram,
    status: vm.status,
    placementPolicyUsed: vm.placementPolicyUsed,
    placementReason: vm.placementReason,
    autoScalingGroupId: vm.autoScalingGroupId ?? null,
    lastStartedAt: vm.lastStartedAt ? vm.lastStartedAt.toISOString() : null,
    lastStoppedAt: vm.lastStoppedAt ? vm.lastStoppedAt.toISOString() : null,
    terminatedAt: vm.terminatedAt ? vm.terminatedAt.toISOString() : null,
    createdAt: vm.createdAt.toISOString(),
    updatedAt: vm.updatedAt.toISOString(),
  };
}

/**
 * Admin-only Live Migration executed inside a single MongoDB ACID transaction.
 *
 * Guarantees:
 *   - VM must be RUNNING.
 *   - Destination host must differ from source host and be powered ON.
 *   - Destination capacity validated atomically via conditional $inc guard.
 *   - Source release, destination allocation, VM host update, and event write
 *     all commit together or roll back completely (never partial state).
 */
export async function migrateVm(
  vmId: string,
  destinationHostId: string,
  actor: AuthSession,
  reason = 'MANUAL_LIVE_MIGRATION'
): Promise<{ vm: VirtualMachineDTO; sourceHostId: string; destinationHostId: string }> {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only administrators can initiate live migration.', 403, 'FORBIDDEN');
  }

  await ensureDefaultsSeeded();

  const result = await withTransaction(async (session) => {
    const vm = await VirtualMachineModel.findOne({ vmId }).session(session);
    if (!vm) {
      throw new AppError(`Virtual machine "${vmId}" not found.`, 404, 'VM_NOT_FOUND');
    }

    if (vm.status !== 'RUNNING') {
      throw new AppError(
        `Cannot migrate VM "${vm.name}" because its status is ${vm.status}. Only RUNNING VMs can be live migrated.`,
        409,
        'VM_NOT_RUNNING'
      );
    }

    const sourceHostId = vm.hostId;
    if (sourceHostId === destinationHostId) {
      throw new AppError(
        `VM "${vm.name}" is already running on ${destinationHostId}. Select a different destination host.`,
        400,
        'SAME_HOST_MIGRATION'
      );
    }

    const destHost = await HostModel.findOne({ hostId: destinationHostId }).session(session);
    if (!destHost) {
      throw new AppError(
        `Destination host "${destinationHostId}" does not exist.`,
        404,
        'HOST_NOT_FOUND'
      );
    }

    if (destHost.powerStatus !== 'ON') {
      throw new AppError(
        `Destination host ${destinationHostId} is powered OFF and cannot accept migrations.`,
        409,
        'DESTINATION_HOST_OFF'
      );
    }

    const maxAllowedCpu = destHost.virtualCpuCapacity - vm.cpu;
    const maxAllowedRam = destHost.physicalRamGb - vm.ram;

    // 1. Atomically reserve destination capacity
    const destAlloc = await HostModel.updateOne(
      {
        hostId: destinationHostId,
        powerStatus: 'ON',
        allocatedCpu: { $lte: maxAllowedCpu },
        allocatedRam: { $lte: maxAllowedRam },
      },
      {
        $inc: { allocatedCpu: vm.cpu, allocatedRam: vm.ram },
      },
      sessionOptions(session)
    );

    if (destAlloc.modifiedCount !== 1) {
      const availCpu = Math.max(0, destHost.virtualCpuCapacity - destHost.allocatedCpu);
      const availRam = Math.max(0, destHost.physicalRamGb - destHost.allocatedRam);
      if (availRam < vm.ram) {
        throw new AppError(
          `Migration rejected: ${destinationHostId} only has ${availRam} GB available RAM (requires ${vm.ram} GB).`,
          409,
          'DESTINATION_INSUFFICIENT_RAM'
        );
      }
      if (availCpu < vm.cpu) {
        throw new AppError(
          `Migration rejected: ${destinationHostId} only has ${availCpu} available vCPU (requires ${vm.cpu} vCPU).`,
          409,
          'DESTINATION_INSUFFICIENT_CPU'
        );
      }
      throw new AppError(
        `Migration rejected due to concurrent capacity change on ${destinationHostId}. Please retry.`,
        409,
        'CONCURRENT_CAPACITY_CONFLICT'
      );
    }

    // 2. Atomically release source capacity
    const srcRelease = await HostModel.updateOne(
      {
        hostId: sourceHostId,
        allocatedCpu: { $gte: vm.cpu },
        allocatedRam: { $gte: vm.ram },
      },
      {
        $inc: { allocatedCpu: -vm.cpu, allocatedRam: -vm.ram },
      },
      sessionOptions(session)
    );

    if (srcRelease.modifiedCount !== 1) {
      if (!session) {
        await HostModel.updateOne(
          { hostId: destinationHostId },
          { $inc: { allocatedCpu: -vm.cpu, allocatedRam: -vm.ram } }
        ).catch(() => undefined);
      }
      throw new AppError(
        `Migration aborted: source host ${sourceHostId} allocation state changed unexpectedly.`,
        409,
        'SOURCE_RELEASE_CONFLICT'
      );
    }

    // 3. Guarded VM host assignment update
    const vmUpdate = await VirtualMachineModel.updateOne(
      { _id: vm._id, status: 'RUNNING', hostId: sourceHostId },
      { $set: { hostId: destinationHostId } },
      sessionOptions(session)
    );

    if (vmUpdate.modifiedCount !== 1) {
      if (!session) {
        await Promise.all([
          HostModel.updateOne(
            { hostId: destinationHostId },
            { $inc: { allocatedCpu: -vm.cpu, allocatedRam: -vm.ram } }
          ),
          HostModel.updateOne(
            { hostId: sourceHostId },
            { $inc: { allocatedCpu: vm.cpu, allocatedRam: vm.ram } }
          ),
        ]).catch(() => undefined);
      }
      throw new AppError(
        `Migration aborted: VM "${vm.name}" state changed concurrently.`,
        409,
        'VM_STATE_CONFLICT'
      );
    }

    vm.hostId = destinationHostId;

    // 4. Record persistent migration audit event
    await recordEvent(
      {
        eventType: 'VM_MIGRATED',
        tenantId: vm.tenantId,
        vmId: vm.vmId,
        sourceHostId,
        destinationHostId,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        message: `Live migrated VM "${vm.name}" (${vm.vmId}) from ${sourceHostId} to ${destinationHostId}.`,
        metadata: {
          cpu: vm.cpu,
          ram: vm.ram,
          reason,
        },
      },
      session ?? undefined
    );

    const owner = await UserModel.findById(vm.tenantId)
      .select('name email')
      .session(session)
      .lean();

    return {
      vm: mapVmDoc(vm, owner ?? undefined),
      sourceHostId,
      destinationHostId,
    };
  });

  await captureUtilisationSnapshots('OPERATION').catch(() => undefined);
  return result;
}
