import mongoose from 'mongoose';
import { AppError } from '@/lib/apiResponse';
import type { AuthSession } from '@/lib/auth';
import { connectDB, sessionOptions, withTransaction } from '@/lib/db';
import { ensureDefaultsSeeded } from '@/lib/seedDefaults';
import { generateShortId } from '@/lib/utils';
import { HostModel } from '@/models/Host';
import { OSImageModel } from '@/models/OSImage';
import { UserModel } from '@/models/User';
import { VirtualMachineModel } from '@/models/VirtualMachine';
import { syncClosedBillingRecordsForVm } from '@/services/billingService';
import { recordEvent } from '@/services/eventService';
import { mapVmDoc } from '@/services/migrationService';
import { selectHostForPlacement } from '@/services/placementService';
import { getSystemSettings } from '@/services/settingsService';
import { captureUtilisationSnapshots } from '@/services/snapshotService';
import type { VirtualMachineDTO } from '@/types';

export interface CreateVmInput {
  name: string;
  cpu: number;
  ram: number;
  osImageId: string;
  autoScalingGroupId?: string | null;
}

export async function listVmsForSession(
  session: AuthSession,
  filters?: { status?: string; hostId?: string; tenantId?: string }
): Promise<VirtualMachineDTO[]> {
  await connectDB();
  await ensureDefaultsSeeded();

  const query: Record<string, unknown> = {};
  if (session.role === 'TENANT') {
    // Strict backend tenant isolation
    query.tenantId = new mongoose.Types.ObjectId(session.userId);
  } else if (filters?.tenantId && mongoose.Types.ObjectId.isValid(filters.tenantId)) {
    query.tenantId = new mongoose.Types.ObjectId(filters.tenantId);
  }

  if (filters?.status && ['RUNNING', 'STOPPED', 'TERMINATED'].includes(filters.status)) {
    query.status = filters.status;
  }
  if (filters?.hostId) {
    query.hostId = filters.hostId;
  }

  const vms = await VirtualMachineModel.find(query).sort({ createdAt: -1 }).lean();
  const tenantIds = Array.from(new Set(vms.map((v) => v.tenantId.toString())));
  const users =
    tenantIds.length > 0
      ? await UserModel.find({ _id: { $in: tenantIds } })
          .select('_id name email')
          .lean()
      : [];
  const userMap = new Map(users.map((u) => [u._id.toString(), { name: u.name, email: u.email }]));

  return vms.map((vm) => mapVmDoc(vm, userMap.get(vm.tenantId.toString())));
}

export async function getVmByIdForSession(
  vmId: string,
  session: AuthSession
): Promise<VirtualMachineDTO> {
  await connectDB();
  const vm = await VirtualMachineModel.findOne({ vmId }).lean();
  if (!vm) {
    throw new AppError(`Virtual machine "${vmId}" not found.`, 404, 'VM_NOT_FOUND');
  }

  if (session.role !== 'ADMIN' && vm.tenantId.toString() !== session.userId) {
    throw new AppError('You do not have permission to view this virtual machine.', 403, 'FORBIDDEN');
  }

  const owner = await UserModel.findById(vm.tenantId).select('name email').lean();
  return mapVmDoc(vm, owner ?? undefined);
}

/**
 * CREATE VM:
 *   1. Validates OS image exists and is ACTIVE.
 *   2. Executes active placement policy (BEST_FIT or FIRST_FIT).
 *   3. Atomically reserves host CPU & RAM inside a MongoDB transaction.
 *   4. Creates VM document + VM_CREATED event.
 *   5. On rejection, records VM_CREATION_REJECTED and returns exact deficit reason.
 */
export async function createVm(
  input: CreateVmInput,
  actor: AuthSession
): Promise<{ vm: VirtualMachineDTO; placementReason: string }> {
  await connectDB();
  await ensureDefaultsSeeded();

  const image = await OSImageModel.findOne({ imageId: input.osImageId, status: 'ACTIVE' }).lean();
  if (!image) {
    throw new AppError(
      `Selected operating system image "${input.osImageId}" is not available.`,
      400,
      'INVALID_OS_IMAGE'
    );
  }

  const settings = await getSystemSettings();

  let rejectionReason: string | null = null;
  let rejectionCode = 'NO_CAPACITY';

  try {
    const result = await withTransaction(async (session) => {
      const hosts = await HostModel.find().sort({ hostId: 1 }).session(session).lean();

      const placement = selectHostForPlacement(
        hosts.map((h) => ({
          hostId: h.hostId,
          name: h.name,
          virtualCpuCapacity: h.virtualCpuCapacity,
          physicalRamGb: h.physicalRamGb,
          allocatedCpu: h.allocatedCpu,
          allocatedRam: h.allocatedRam,
          powerStatus: h.powerStatus,
        })),
        {
          cpu: input.cpu,
          ram: input.ram,
          policy: settings.placementPolicy,
        }
      );

      if (!placement.ok) {
        rejectionReason = placement.reason;
        rejectionCode = placement.code;
        throw new AppError(placement.reason, 409, placement.code);
      }

      const target = placement.host;
      const maxAllowedCpu = target.virtualCpuCapacity - input.cpu;
      const maxAllowedRam = target.physicalRamGb - input.ram;

      // Conditional atomic reservation prevents race-condition over-allocation
      const alloc = await HostModel.updateOne(
        {
          hostId: target.hostId,
          powerStatus: 'ON',
          allocatedCpu: { $lte: maxAllowedCpu },
          allocatedRam: { $lte: maxAllowedRam },
        },
        {
          $inc: { allocatedCpu: input.cpu, allocatedRam: input.ram },
        },
        sessionOptions(session)
      );

      if (alloc.modifiedCount !== 1) {
        rejectionReason = `Host ${target.hostId} capacity changed concurrently. Please retry VM creation.`;
        rejectionCode = 'CONCURRENT_CAPACITY_CONFLICT';
        throw new AppError(rejectionReason, 409, rejectionCode);
      }

      const now = new Date();
      const vmId = generateShortId('vm');
      let created;
      try {
        const docs = await VirtualMachineModel.create(
          [
            {
              vmId,
              name: input.name,
              tenantId: new mongoose.Types.ObjectId(actor.userId),
              hostId: target.hostId,
              osImageId: image.imageId,
              osImageName: image.name,
              cpu: input.cpu,
              ram: input.ram,
              status: 'RUNNING',
              placementPolicyUsed: placement.policyUsed,
              placementReason: placement.reason,
              autoScalingGroupId: input.autoScalingGroupId ?? null,
              lastStartedAt: now,
              lastStoppedAt: null,
              terminatedAt: null,
            },
          ],
          sessionOptions(session)
        );
        created = docs[0];

        await recordEvent(
          {
            eventType: 'VM_CREATED',
            tenantId: actor.userId,
            vmId,
            destinationHostId: target.hostId,
            actorId: actor.userId,
            actorEmail: actor.email,
            actorRole: actor.role,
            message: `Created VM "${input.name}" (${vmId}) on ${target.hostId} (${input.cpu} vCPU, ${input.ram} GB RAM, ${image.name}) via ${placement.policyUsed}.`,
            metadata: {
              cpu: input.cpu,
              ram: input.ram,
              osImageId: image.imageId,
              osImageName: image.name,
              policy: placement.policyUsed,
              placementReason: placement.reason,
            },
            timestamp: now,
          },
          session ?? undefined
        );
      } catch (writeErr) {
        if (!session) {
          await HostModel.updateOne(
            { hostId: target.hostId },
            { $inc: { allocatedCpu: -input.cpu, allocatedRam: -input.ram } }
          ).catch(() => undefined);
          if (created) {
            await VirtualMachineModel.deleteOne({ _id: created._id }).catch(() => undefined);
          }
        }
        throw writeErr;
      }

      return {
        vm: mapVmDoc(created, { name: actor.name, email: actor.email }),
        placementReason: placement.reason,
      };
    });

    await captureUtilisationSnapshots('OPERATION').catch(() => undefined);
    return result;
  } catch (error) {
    if (rejectionReason) {
      // Persist rejection event OUTSIDE the rolled-back transaction
      await recordEvent({
        eventType: 'VM_CREATION_REJECTED',
        tenantId: actor.userId,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        message: `VM creation rejected for "${input.name}" (${input.cpu} vCPU, ${input.ram} GB RAM): ${rejectionReason}`,
        metadata: {
          requestedName: input.name,
          cpu: input.cpu,
          ram: input.ram,
          osImageId: image.imageId,
          policy: settings.placementPolicy,
          code: rejectionCode,
          reason: rejectionReason,
        },
      }).catch(() => undefined);
    }
    throw error;
  }
}

/**
 * STOP VM:
 *   - Must be RUNNING.
 *   - Releases CPU & RAM on existing host.
 *   - Keeps VM assigned to its existing host.
 *   - Records VM_STOPPED event & persists closed billing interval.
 */
export async function stopVm(vmId: string, actor: AuthSession): Promise<VirtualMachineDTO> {
  await ensureDefaultsSeeded();

  const updated = await withTransaction(async (session) => {
    const vm = await VirtualMachineModel.findOne({ vmId }).session(session);
    if (!vm) {
      throw new AppError(`Virtual machine "${vmId}" not found.`, 404, 'VM_NOT_FOUND');
    }

    if (actor.role !== 'ADMIN' && vm.tenantId.toString() !== actor.userId) {
      throw new AppError('You do not have permission to stop this VM.', 403, 'FORBIDDEN');
    }

    if (vm.status !== 'RUNNING') {
      throw new AppError(
        `Cannot stop VM "${vm.name}" because it is currently ${vm.status}.`,
        409,
        'INVALID_VM_STATE'
      );
    }

    const now = new Date();
    const vmGuard = await VirtualMachineModel.updateOne(
      { _id: vm._id, status: 'RUNNING' },
      { $set: { status: 'STOPPED', lastStoppedAt: now } },
      sessionOptions(session)
    );

    if (vmGuard.modifiedCount !== 1) {
      throw new AppError(`VM "${vm.name}" state changed concurrently. Please retry.`, 409, 'VM_STATE_CONFLICT');
    }

    const hostRelease = await HostModel.updateOne(
      {
        hostId: vm.hostId,
        allocatedCpu: { $gte: vm.cpu },
        allocatedRam: { $gte: vm.ram },
      },
      {
        $inc: { allocatedCpu: -vm.cpu, allocatedRam: -vm.ram },
      },
      sessionOptions(session)
    );

    if (hostRelease.modifiedCount !== 1) {
      if (!session) {
        await VirtualMachineModel.updateOne(
          { _id: vm._id },
          { $set: { status: 'RUNNING', lastStoppedAt: vm.lastStoppedAt } }
        ).catch(() => undefined);
      }
      throw new AppError(
        `Failed to release resources on host ${vm.hostId}. Operation rolled back.`,
        409,
        'HOST_RELEASE_CONFLICT'
      );
    }

    vm.status = 'STOPPED';
    vm.lastStoppedAt = now;

    await recordEvent(
      {
        eventType: 'VM_STOPPED',
        tenantId: vm.tenantId,
        vmId: vm.vmId,
        sourceHostId: vm.hostId,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        message: `Stopped VM "${vm.name}" (${vm.vmId}); released ${vm.cpu} vCPU and ${vm.ram} GB RAM on ${vm.hostId}.`,
        metadata: { cpu: vm.cpu, ram: vm.ram },
        timestamp: now,
      },
      session ?? undefined
    );

    await syncClosedBillingRecordsForVm(
      vm.tenantId,
      { vmId: vm.vmId, vmName: vm.name, status: vm.status, cpu: vm.cpu, ram: vm.ram },
      session ?? undefined
    );

    const owner = await UserModel.findById(vm.tenantId)
      .select('name email')
      .session(session)
      .lean();
    return mapVmDoc(vm, owner ?? undefined);
  });

  await captureUtilisationSnapshots('OPERATION').catch(() => undefined);
  return updated;
}

/**
 * START VM:
 *   1. Must be STOPPED.
 *   2. Checks resources on its existing host first.
 *   3. If insufficient and autoMigrateOnStart is enabled, attempts placement on another powered-on host.
 *   4. Otherwise rejects and records VM_RESTART_REJECTED with exact resource deficit.
 */
export async function startVm(vmId: string, actor: AuthSession): Promise<{
  vm: VirtualMachineDTO;
  autoMigrated: boolean;
  previousHostId?: string;
}> {
  await ensureDefaultsSeeded();
  const settings = await getSystemSettings();

  let rejectVmMeta: {
    tenantId: mongoose.Types.ObjectId;
    vmId: string;
    name: string;
    hostId: string;
    cpu: number;
    ram: number;
  } | null = null as {
    tenantId: mongoose.Types.ObjectId;
    vmId: string;
    name: string;
    hostId: string;
    cpu: number;
    ram: number;
  } | null;
  let rejectReason: string | null = null as string | null;
  let rejectCode = 'RESTART_REJECTED';

  try {
    const result = await withTransaction(async (session) => {
      const vm = await VirtualMachineModel.findOne({ vmId }).session(session);
      if (!vm) {
        throw new AppError(`Virtual machine "${vmId}" not found.`, 404, 'VM_NOT_FOUND');
      }

      if (actor.role !== 'ADMIN' && vm.tenantId.toString() !== actor.userId) {
        throw new AppError('You do not have permission to start this VM.', 403, 'FORBIDDEN');
      }

      if (vm.status !== 'STOPPED') {
        throw new AppError(
          `Cannot start VM "${vm.name}" because it is currently ${vm.status}.`,
          409,
          'INVALID_VM_STATE'
        );
      }

      const currentHost = await HostModel.findOne({ hostId: vm.hostId }).session(session);
      const now = new Date();
      let targetHostId = vm.hostId;
      let autoMigrated = false;
      const previousHostId = vm.hostId;

      let allocatedOnCurrent = false;
      if (currentHost && currentHost.powerStatus === 'ON') {
        const alloc = await HostModel.updateOne(
          {
            hostId: currentHost.hostId,
            powerStatus: 'ON',
            allocatedCpu: { $lte: currentHost.virtualCpuCapacity - vm.cpu },
            allocatedRam: { $lte: currentHost.physicalRamGb - vm.ram },
          },
          { $inc: { allocatedCpu: vm.cpu, allocatedRam: vm.ram } },
          sessionOptions(session)
        );
        allocatedOnCurrent = alloc.modifiedCount === 1;
      }

      if (!allocatedOnCurrent) {
        if (!settings.autoMigrateOnStart) {
          const reason =
            currentHost && currentHost.powerStatus === 'OFF'
              ? `Cannot restart VM "${vm.name}": assigned host ${vm.hostId} is powered OFF.`
              : (() => {
                  const availRam = currentHost
                    ? Math.max(0, currentHost.physicalRamGb - currentHost.allocatedRam)
                    : 0;
                  const availCpu = currentHost
                    ? Math.max(0, currentHost.virtualCpuCapacity - currentHost.allocatedCpu)
                    : 0;
                  if (availRam < vm.ram) {
                    return `Cannot restart VM "${vm.name}": host ${vm.hostId} only has ${availRam} GB available RAM (needs ${vm.ram} GB).`;
                  }
                  return `Cannot restart VM "${vm.name}": host ${vm.hostId} only has ${availCpu} available vCPU (needs ${vm.cpu} vCPU).`;
                })();

          rejectVmMeta = {
            tenantId: vm.tenantId,
            vmId: vm.vmId,
            name: vm.name,
            hostId: vm.hostId,
            cpu: vm.cpu,
            ram: vm.ram,
          };
          rejectReason = reason;
          rejectCode = 'HOST_INSUFFICIENT_RESOURCES';
          throw new AppError(reason, 409, rejectCode);
        }

        // Attempt auto-migration placement on other powered-on hosts
        const otherHosts = await HostModel.find({ hostId: { $ne: vm.hostId } })
          .sort({ hostId: 1 })
          .session(session)
          .lean();

        const placement = selectHostForPlacement(
          otherHosts.map((h) => ({
            hostId: h.hostId,
            name: h.name,
            virtualCpuCapacity: h.virtualCpuCapacity,
            physicalRamGb: h.physicalRamGb,
            allocatedCpu: h.allocatedCpu,
            allocatedRam: h.allocatedRam,
            powerStatus: h.powerStatus,
          })),
          { cpu: vm.cpu, ram: vm.ram, policy: settings.placementPolicy }
        );

        if (!placement.ok) {
          rejectVmMeta = {
            tenantId: vm.tenantId,
            vmId: vm.vmId,
            name: vm.name,
            hostId: vm.hostId,
            cpu: vm.cpu,
            ram: vm.ram,
          };
          rejectReason = `Restart rejected: ${vm.hostId} lacks capacity and ${placement.reason}`;
          rejectCode = placement.code;
          throw new AppError(rejectReason, 409, rejectCode);
        }

        const dest = placement.host;
        const destAlloc = await HostModel.updateOne(
          {
            hostId: dest.hostId,
            powerStatus: 'ON',
            allocatedCpu: { $lte: dest.virtualCpuCapacity - vm.cpu },
            allocatedRam: { $lte: dest.physicalRamGb - vm.ram },
          },
          { $inc: { allocatedCpu: vm.cpu, allocatedRam: vm.ram } },
          sessionOptions(session)
        );

        if (destAlloc.modifiedCount !== 1) {
          rejectVmMeta = {
            tenantId: vm.tenantId,
            vmId: vm.vmId,
            name: vm.name,
            hostId: vm.hostId,
            cpu: vm.cpu,
            ram: vm.ram,
          };
          rejectReason = `Restart aborted due to concurrent allocation on ${dest.hostId}. Please retry.`;
          rejectCode = 'CONCURRENT_CAPACITY_CONFLICT';
          throw new AppError(rejectReason, 409, rejectCode);
        }

        targetHostId = dest.hostId;
        autoMigrated = true;

        await recordEvent(
          {
            eventType: 'VM_MIGRATED',
            tenantId: vm.tenantId,
            vmId: vm.vmId,
            sourceHostId: previousHostId,
            destinationHostId: targetHostId,
            actorId: actor.userId,
            actorEmail: actor.email,
            actorRole: actor.role,
            message: `Auto-migrated stopped VM "${vm.name}" from ${previousHostId} to ${targetHostId} on restart (${placement.policyUsed}).`,
            metadata: {
              cpu: vm.cpu,
              ram: vm.ram,
              reason: 'AUTO_MIGRATE_ON_START',
              policy: placement.policyUsed,
            },
            timestamp: now,
          },
          session ?? undefined
        );
      }

      const vmGuard = await VirtualMachineModel.updateOne(
        { _id: vm._id, status: 'STOPPED' },
        {
          $set: {
            status: 'RUNNING',
            hostId: targetHostId,
            lastStartedAt: now,
          },
        },
        sessionOptions(session)
      );

      if (vmGuard.modifiedCount !== 1) {
        if (!session) {
          await HostModel.updateOne(
            { hostId: targetHostId },
            { $inc: { allocatedCpu: -vm.cpu, allocatedRam: -vm.ram } }
          ).catch(() => undefined);
        }
        throw new AppError(`VM "${vm.name}" state changed concurrently.`, 409, 'VM_STATE_CONFLICT');
      }

      vm.status = 'RUNNING';
      vm.hostId = targetHostId;
      vm.lastStartedAt = now;

      await recordEvent(
        {
          eventType: 'VM_STARTED',
          tenantId: vm.tenantId,
          vmId: vm.vmId,
          destinationHostId: targetHostId,
          actorId: actor.userId,
          actorEmail: actor.email,
          actorRole: actor.role,
          message: autoMigrated
            ? `Started VM "${vm.name}" (${vm.vmId}) on ${targetHostId} (auto-migrated from ${previousHostId}).`
            : `Started VM "${vm.name}" (${vm.vmId}) on ${targetHostId}.`,
          metadata: { cpu: vm.cpu, ram: vm.ram, autoMigrated },
          timestamp: now,
        },
        session ?? undefined
      );

      const owner = await UserModel.findById(vm.tenantId)
        .select('name email')
        .session(session)
        .lean();

      return {
        vm: mapVmDoc(vm, owner ?? undefined),
        autoMigrated,
        previousHostId: autoMigrated ? previousHostId : undefined,
      };
    });

    await captureUtilisationSnapshots('OPERATION').catch(() => undefined);
    return result;
  } catch (error) {
    if (rejectVmMeta && rejectReason) {
      const meta = rejectVmMeta;
      await recordEvent({
        eventType: 'VM_RESTART_REJECTED',
        tenantId: meta.tenantId,
        vmId: meta.vmId,
        sourceHostId: meta.hostId,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        message: rejectReason,
        metadata: { cpu: meta.cpu, ram: meta.ram, code: rejectCode },
      }).catch(() => undefined);
    }
    throw error;
  }
}

/**
 * TERMINATE VM:
 *   - Releases resources if currently RUNNING.
 *   - Preserves VM record, event history, and billing records permanently.
 *   - Prevents double-release on repeated terminate requests.
 */
export async function terminateVm(vmId: string, actor: AuthSession): Promise<VirtualMachineDTO> {
  await ensureDefaultsSeeded();

  const updated = await withTransaction(async (session) => {
    const vm = await VirtualMachineModel.findOne({ vmId }).session(session);
    if (!vm) {
      throw new AppError(`Virtual machine "${vmId}" not found.`, 404, 'VM_NOT_FOUND');
    }

    if (actor.role !== 'ADMIN' && vm.tenantId.toString() !== actor.userId) {
      throw new AppError('You do not have permission to terminate this VM.', 403, 'FORBIDDEN');
    }

    if (vm.status === 'TERMINATED') {
      throw new AppError(`VM "${vm.name}" is already TERMINATED.`, 409, 'ALREADY_TERMINATED');
    }

    const wasRunning = vm.status === 'RUNNING';
    const previousStatus = vm.status;
    const now = new Date();

    const vmGuard = await VirtualMachineModel.updateOne(
      { _id: vm._id, status: previousStatus },
      { $set: { status: 'TERMINATED', terminatedAt: now } },
      sessionOptions(session)
    );

    if (vmGuard.modifiedCount !== 1) {
      throw new AppError(`VM "${vm.name}" state changed concurrently.`, 409, 'VM_STATE_CONFLICT');
    }

    if (wasRunning) {
      const hostRelease = await HostModel.updateOne(
        {
          hostId: vm.hostId,
          allocatedCpu: { $gte: vm.cpu },
          allocatedRam: { $gte: vm.ram },
        },
        { $inc: { allocatedCpu: -vm.cpu, allocatedRam: -vm.ram } },
        sessionOptions(session)
      );

      if (hostRelease.modifiedCount !== 1) {
        if (!session) {
          await VirtualMachineModel.updateOne(
            { _id: vm._id },
            { $set: { status: previousStatus, terminatedAt: null } }
          ).catch(() => undefined);
        }
        throw new AppError(
          `Failed to release host resources on ${vm.hostId} during termination.`,
          409,
          'HOST_RELEASE_CONFLICT'
        );
      }
    }

    vm.status = 'TERMINATED';
    vm.terminatedAt = now;

    await recordEvent(
      {
        eventType: 'VM_TERMINATED',
        tenantId: vm.tenantId,
        vmId: vm.vmId,
        sourceHostId: vm.hostId,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        message: wasRunning
          ? `Terminated RUNNING VM "${vm.name}" (${vm.vmId}); released ${vm.cpu} vCPU and ${vm.ram} GB RAM on ${vm.hostId}.`
          : `Terminated STOPPED VM "${vm.name}" (${vm.vmId}); history and billing preserved.`,
        metadata: { cpu: vm.cpu, ram: vm.ram, wasRunning },
        timestamp: now,
      },
      session ?? undefined
    );

    if (wasRunning) {
      await syncClosedBillingRecordsForVm(
        vm.tenantId,
        { vmId: vm.vmId, vmName: vm.name, status: vm.status, cpu: vm.cpu, ram: vm.ram },
        session ?? undefined
      );
    }

    const owner = await UserModel.findById(vm.tenantId)
      .select('name email')
      .session(session)
      .lean();
    return mapVmDoc(vm, owner ?? undefined);
  });

  await captureUtilisationSnapshots('OPERATION').catch(() => undefined);
  return updated;
}
