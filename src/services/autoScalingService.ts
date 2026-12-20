import mongoose from 'mongoose';
import { AppError } from '@/lib/apiResponse';
import type { AuthSession } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { ensureDefaultsSeeded } from '@/lib/seedDefaults';
import { generateShortId, safePercentage } from '@/lib/utils';
import { AutoScalingGroupModel } from '@/models/AutoScalingGroup';
import { HostModel } from '@/models/Host';
import { OSImageModel } from '@/models/OSImage';
import { UserModel } from '@/models/User';
import { VirtualMachineModel } from '@/models/VirtualMachine';
import { recordEvent } from '@/services/eventService';
import { createVm } from '@/services/vmService';
import type { AutoScalingGroupDTO } from '@/types';

export async function listAutoScalingGroups(session: AuthSession): Promise<AutoScalingGroupDTO[]> {
  await connectDB();
  await ensureDefaultsSeeded();

  const filter =
    session.role === 'ADMIN' ? {} : { ownerId: new mongoose.Types.ObjectId(session.userId) };

  const groups = await AutoScalingGroupModel.find(filter).sort({ createdAt: -1 }).lean();
  const [images, users, vmCounts] = await Promise.all([
    OSImageModel.find().select('imageId name').lean(),
    UserModel.find({
      _id: { $in: groups.map((g) => g.ownerId) },
    })
      .select('_id email')
      .lean(),
    VirtualMachineModel.aggregate<{ _id: string; count: number }>([
      {
        $match: {
          autoScalingGroupId: { $in: groups.map((g) => g.groupId) },
          status: 'RUNNING',
        },
      },
      { $group: { _id: '$autoScalingGroupId', count: { $sum: 1 } } },
    ]),
  ]);

  const imgMap = new Map(images.map((i) => [i.imageId, i.name]));
  const userMap = new Map(users.map((u) => [u._id.toString(), u.email]));
  const countMap = new Map(vmCounts.map((c) => [c._id, c.count]));

  return groups.map((g) => ({
    groupId: g.groupId,
    name: g.name,
    ownerId: g.ownerId.toString(),
    ownerEmail: userMap.get(g.ownerId.toString()),
    osImageId: g.osImageId,
    osImageName: imgMap.get(g.osImageId) ?? g.osImageId,
    cpuPerInstance: g.cpuPerInstance,
    ramPerInstance: g.ramPerInstance,
    cpuThresholdPct: g.cpuThresholdPct,
    minInstances: g.minInstances,
    maxInstances: g.maxInstances,
    cooldownSeconds: g.cooldownSeconds,
    status: g.status,
    currentInstanceCount: countMap.get(g.groupId) ?? 0,
    lastTriggeredAt: g.lastTriggeredAt ? g.lastTriggeredAt.toISOString() : null,
    lastEvaluatedAt: g.lastEvaluatedAt ? g.lastEvaluatedAt.toISOString() : null,
    createdAt: g.createdAt.toISOString(),
  }));
}

export async function createAutoScalingGroup(
  input: {
    name: string;
    osImageId: string;
    cpuPerInstance: number;
    ramPerInstance: number;
    cpuThresholdPct: number;
    minInstances: number;
    maxInstances: number;
    cooldownSeconds: number;
  },
  actor: AuthSession
): Promise<AutoScalingGroupDTO> {
  await connectDB();
  await ensureDefaultsSeeded();

  if (input.minInstances > input.maxInstances) {
    throw new AppError('minInstances cannot be greater than maxInstances.', 400, 'INVALID_BOUNDS');
  }

  const image = await OSImageModel.findOne({ imageId: input.osImageId, status: 'ACTIVE' }).lean();
  if (!image) {
    throw new AppError(`OS image "${input.osImageId}" not found.`, 400, 'INVALID_OS_IMAGE');
  }

  const groupId = generateShortId('asg');
  const created = await AutoScalingGroupModel.create({
    groupId,
    name: input.name,
    ownerId: new mongoose.Types.ObjectId(actor.userId),
    osImageId: image.imageId,
    cpuPerInstance: input.cpuPerInstance,
    ramPerInstance: input.ramPerInstance,
    cpuThresholdPct: input.cpuThresholdPct,
    minInstances: input.minInstances,
    maxInstances: input.maxInstances,
    cooldownSeconds: input.cooldownSeconds,
    status: 'ACTIVE',
  });

  return {
    groupId: created.groupId,
    name: created.name,
    ownerId: created.ownerId.toString(),
    ownerEmail: actor.email,
    osImageId: created.osImageId,
    osImageName: image.name,
    cpuPerInstance: created.cpuPerInstance,
    ramPerInstance: created.ramPerInstance,
    cpuThresholdPct: created.cpuThresholdPct,
    minInstances: created.minInstances,
    maxInstances: created.maxInstances,
    cooldownSeconds: created.cooldownSeconds,
    status: created.status,
    currentInstanceCount: 0,
    lastTriggeredAt: null,
    lastEvaluatedAt: null,
    createdAt: created.createdAt.toISOString(),
  };
}

/**
 * Evaluates average cluster CPU utilisation against the group's threshold.
 * If exceeded and within maxInstances + cooldown, launches a new VM through
 * the normal placement/capacity-validated VM creation pipeline.
 */
export async function evaluateAutoScalingGroup(
  groupId: string,
  actor: AuthSession,
  overrideObservedCpuPct?: number
): Promise<{
  triggered: boolean;
  observedAvgCpuPct: number;
  thresholdPct: number;
  reason: string;
  createdVmId?: string;
}> {
  await connectDB();
  const group = await AutoScalingGroupModel.findOne({ groupId });
  if (!group) {
    throw new AppError(`Auto-scaling group "${groupId}" not found.`, 404, 'ASG_NOT_FOUND');
  }

  if (actor.role !== 'ADMIN' && group.ownerId.toString() !== actor.userId) {
    throw new AppError('Forbidden.', 403, 'FORBIDDEN');
  }

  const hosts = await HostModel.find({ powerStatus: 'ON' }).lean();
  const totalVcpu = hosts.reduce((s, h) => s + h.virtualCpuCapacity, 0);
  const usedVcpu = hosts.reduce((s, h) => s + h.allocatedCpu, 0);
  const measuredAvgCpuPct = safePercentage(usedVcpu, totalVcpu);
  const observedAvgCpuPct =
    typeof overrideObservedCpuPct === 'number' ? overrideObservedCpuPct : measuredAvgCpuPct;

  const now = new Date();
  group.lastEvaluatedAt = now;

  const currentCount = await VirtualMachineModel.countDocuments({
    autoScalingGroupId: group.groupId,
    status: 'RUNNING',
  });

  if (group.status !== 'ACTIVE') {
    await group.save();
    return {
      triggered: false,
      observedAvgCpuPct,
      thresholdPct: group.cpuThresholdPct,
      reason: 'Auto-scaling group is PAUSED.',
    };
  }

  if (observedAvgCpuPct < group.cpuThresholdPct) {
    await group.save();
    return {
      triggered: false,
      observedAvgCpuPct,
      thresholdPct: group.cpuThresholdPct,
      reason: `Average CPU utilisation (${observedAvgCpuPct}%) is below threshold (${group.cpuThresholdPct}%).`,
    };
  }

  if (currentCount >= group.maxInstances) {
    await group.save();
    return {
      triggered: false,
      observedAvgCpuPct,
      thresholdPct: group.cpuThresholdPct,
      reason: `Group has already reached maxInstances (${group.maxInstances}).`,
    };
  }

  if (group.lastTriggeredAt) {
    const elapsedSec = (now.getTime() - group.lastTriggeredAt.getTime()) / 1000;
    if (elapsedSec < group.cooldownSeconds) {
      await group.save();
      return {
        triggered: false,
        observedAvgCpuPct,
        thresholdPct: group.cpuThresholdPct,
        reason: `Cooldown active (${Math.ceil(group.cooldownSeconds - elapsedSec)}s remaining).`,
      };
    }
  }

  const vmName = `${group.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}-${currentCount + 1}`;
  const { vm } = await createVm(
    {
      name: vmName.slice(0, 60),
      cpu: group.cpuPerInstance,
      ram: group.ramPerInstance,
      osImageId: group.osImageId,
      autoScalingGroupId: group.groupId,
    },
    actor
  );

  group.lastTriggeredAt = now;
  await group.save();

  await recordEvent({
    eventType: 'AUTO_SCALING_TRIGGERED',
    tenantId: actor.userId,
    vmId: vm.vmId,
    destinationHostId: vm.hostId,
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: 'SYSTEM',
    message: `Auto-scaling group "${group.name}" scaled out VM "${vm.name}" (${vm.vmId}) on ${vm.hostId} because avg CPU ${observedAvgCpuPct}% ≥ ${group.cpuThresholdPct}%.`,
    metadata: {
      groupId: group.groupId,
      observedAvgCpuPct,
      thresholdPct: group.cpuThresholdPct,
      cpu: group.cpuPerInstance,
      ram: group.ramPerInstance,
    },
  });

  return {
    triggered: true,
    observedAvgCpuPct,
    thresholdPct: group.cpuThresholdPct,
    reason: `Threshold exceeded (${observedAvgCpuPct}% ≥ ${group.cpuThresholdPct}%). Launched ${vm.vmId} on ${vm.hostId}.`,
    createdVmId: vm.vmId,
  };
}
