import { SYSTEM_CONFIG } from '@/config/systemConfig';
import { AppError } from '@/lib/apiResponse';
import type { AuthSession } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { roundTo } from '@/lib/utils';
import { HostModel } from '@/models/Host';
import { VirtualMachineModel } from '@/models/VirtualMachine';
import { recordEvent } from '@/services/eventService';
import { setHostPowerStatus } from '@/services/hostService';
import { migrateVm } from '@/services/migrationService';
import type { ConsolidationPlanMove, ConsolidationResultDTO } from '@/types';

export interface ConsolidationHostState {
  hostId: string;
  virtualCpuCapacity: number;
  physicalRamGb: number;
  allocatedCpu: number;
  allocatedRam: number;
  powerStatus: 'ON' | 'OFF';
}

export interface ConsolidationVmState {
  vmId: string;
  name: string;
  hostId: string;
  cpu: number;
  ram: number;
}

/**
 * PURE First-Fit Decreasing (FFD) Bin-Packing Consolidation Planner.
 *
 * Strategy:
 *   1. Sort VMs largest-first by (RAM DESC, CPU DESC).
 *   2. Place each VM into the earliest host (in deterministic host order) that fits
 *      both CPU and RAM without exceeding capacity.
 *   3. If the new layout strictly frees more hosts (or reduces active host count)
 *      without violating any host constraint, emit the migration list and empty hosts.
 */
export function computeConsolidationPlan(
  hosts: ConsolidationHostState[],
  runningVms: ConsolidationVmState[]
): {
  moves: ConsolidationPlanMove[];
  hostsToPowerOff: string[];
  estimatedWattsSaved: number;
  estimatedKwhPerDaySaved: number;
  estimatedInrPerDaySaved: number;
} {
  const activeHosts = hosts
    .filter((h) => h.powerStatus === 'ON')
    .slice()
    .sort((a, b) => a.hostId.localeCompare(b.hostId));

  if (activeHosts.length <= 1 || runningVms.length === 0) {
    const alreadyEmpty = activeHosts
      .filter((h) => h.allocatedCpu === 0 && h.allocatedRam === 0)
      .map((h) => h.hostId);

    // Never power off all hosts if no VMs exist—leave at least 1 host ON for readiness
    const safePowerOff = runningVms.length === 0 ? alreadyEmpty.slice(1) : alreadyEmpty;
    const watts = safePowerOff.length * SYSTEM_CONFIG.infrastructure.host.idlePowerWatts;
    const kwhDay = roundTo((watts * 24) / 1000, 2);
    const inrDay = roundTo(kwhDay * SYSTEM_CONFIG.infrastructure.host.electricityCostPerKwh, 2);

    return {
      moves: [],
      hostsToPowerOff: safePowerOff,
      estimatedWattsSaved: watts,
      estimatedKwhPerDaySaved: kwhDay,
      estimatedInrPerDaySaved: inrDay,
    };
  }

  // Fresh simulated allocation buckets for active hosts
  const bins = activeHosts.map((h) => ({
    hostId: h.hostId,
    maxCpu: h.virtualCpuCapacity,
    maxRam: h.physicalRamGb,
    usedCpu: 0,
    usedRam: 0,
  }));

  const sortedVms = runningVms.slice().sort((a, b) => {
    if (b.ram !== a.ram) return b.ram - a.ram;
    if (b.cpu !== a.cpu) return b.cpu - a.cpu;
    return a.vmId.localeCompare(b.vmId);
  });

  const targetAssignment = new Map<string, string>();
  for (const vm of sortedVms) {
    const bin = bins.find(
      (b) => b.usedCpu + vm.cpu <= b.maxCpu && b.usedRam + vm.ram <= b.maxRam
    );
    if (!bin) {
      // Fallback: keep current placement if full repacking fails due to fragmentation
      return {
        moves: [],
        hostsToPowerOff: [],
        estimatedWattsSaved: 0,
        estimatedKwhPerDaySaved: 0,
        estimatedInrPerDaySaved: 0,
      };
    }
    bin.usedCpu += vm.cpu;
    bin.usedRam += vm.ram;
    targetAssignment.set(vm.vmId, bin.hostId);
  }

  const currentNonEmptyCount = new Set(runningVms.map((v) => v.hostId)).size;
  const targetNonEmptyCount = bins.filter((b) => b.usedCpu > 0 || b.usedRam > 0).length;

  // Keep move plan only if it reduces active hosts OR empties previously idle hosts
  const moves: ConsolidationPlanMove[] = [];
  if (targetNonEmptyCount < currentNonEmptyCount) {
    for (const vm of sortedVms) {
      const dest = targetAssignment.get(vm.vmId)!;
      if (dest !== vm.hostId) {
        moves.push({
          vmId: vm.vmId,
          vmName: vm.name,
          cpu: vm.cpu,
          ram: vm.ram,
          sourceHostId: vm.hostId,
          destinationHostId: dest,
        });
      }
    }
  }

  const finalUsedHostIds =
    targetNonEmptyCount < currentNonEmptyCount
      ? new Set(bins.filter((b) => b.usedCpu > 0 || b.usedRam > 0).map((b) => b.hostId))
      : new Set(runningVms.map((v) => v.hostId));

  const hostsToPowerOff = activeHosts
    .map((h) => h.hostId)
    .filter((id) => !finalUsedHostIds.has(id));

  const estimatedWattsSaved =
    hostsToPowerOff.length * SYSTEM_CONFIG.infrastructure.host.idlePowerWatts;
  const estimatedKwhPerDaySaved = roundTo((estimatedWattsSaved * 24) / 1000, 2);
  const estimatedInrPerDaySaved = roundTo(
    estimatedKwhPerDaySaved * SYSTEM_CONFIG.infrastructure.host.electricityCostPerKwh,
    2
  );

  return {
    moves,
    hostsToPowerOff,
    estimatedWattsSaved,
    estimatedKwhPerDaySaved,
    estimatedInrPerDaySaved,
  };
}

/**
 * Executes consolidation with an ordered migration strategy that avoids temporary
 * deadlock (if a destination host is temporarily full, it performs a safe pass retry).
 */
export async function runConsolidation(
  dryRun: boolean,
  actor: AuthSession
): Promise<ConsolidationResultDTO> {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only administrators can run infrastructure consolidation.', 403, 'FORBIDDEN');
  }

  await connectDB();

  const [hosts, runningVms] = await Promise.all([
    HostModel.find().sort({ hostId: 1 }).lean(),
    VirtualMachineModel.find({ status: 'RUNNING' }).sort({ vmId: 1 }).lean(),
  ]);

  const plan = computeConsolidationPlan(
    hosts.map((h) => ({
      hostId: h.hostId,
      virtualCpuCapacity: h.virtualCpuCapacity,
      physicalRamGb: h.physicalRamGb,
      allocatedCpu: h.allocatedCpu,
      allocatedRam: h.allocatedRam,
      powerStatus: h.powerStatus,
    })),
    runningVms.map((v) => ({
      vmId: v.vmId,
      name: v.name,
      hostId: v.hostId,
      cpu: v.cpu,
      ram: v.ram,
    }))
  );

  if (dryRun) {
    return {
      dryRun: true,
      plannedMoves: plan.moves,
      executedMoves: [],
      failedMoves: [],
      hostsToPowerOff: plan.hostsToPowerOff,
      hostsPoweredOff: [],
      estimatedWattsSaved: plan.estimatedWattsSaved,
      estimatedKwhPerDaySaved: plan.estimatedKwhPerDaySaved,
      estimatedInrPerDaySaved: plan.estimatedInrPerDaySaved,
      message:
        plan.moves.length === 0 && plan.hostsToPowerOff.length === 0
          ? 'Cluster is already optimally consolidated.'
          : `Preview ready: ${plan.moves.length} migration(s) to power off ${plan.hostsToPowerOff.length} idle host(s), saving ~${plan.estimatedKwhPerDaySaved} kWh/day.`,
    };
  }

  const executedMoves: ConsolidationPlanMove[] = [];
  const pending = [...plan.moves];
  const failedMoves: Array<ConsolidationPlanMove & { reason: string }> = [];

  // Multi-pass execution handles swaps where freeing a host unblocks subsequent moves
  for (let pass = 0; pass < 3 && pending.length > 0; pass++) {
    let madeProgress = false;
    for (let i = pending.length - 1; i >= 0; i--) {
      const move = pending[i];
      try {
        await migrateVm(move.vmId, move.destinationHostId, actor, 'CONSOLIDATION');
        executedMoves.push(move);
        pending.splice(i, 1);
        madeProgress = true;
      } catch (err) {
        if (pass === 2) {
          failedMoves.push({
            ...move,
            reason: err instanceof Error ? err.message : 'Migration failed',
          });
          pending.splice(i, 1);
        }
      }
    }
    if (!madeProgress && pass < 2) break;
  }

  // Power off truly empty hosts only
  const hostsPoweredOff: string[] = [];
  const refreshedHosts = await HostModel.find({ powerStatus: 'ON' }).sort({ hostId: 1 }).lean();
  const stillRunning = await VirtualMachineModel.countDocuments({ status: 'RUNNING' });

  for (const h of refreshedHosts) {
    if (h.allocatedCpu === 0 && h.allocatedRam === 0 && plan.hostsToPowerOff.includes(h.hostId)) {
      if (stillRunning === 0 && hostsPoweredOff.length >= refreshedHosts.length - 1) {
        // Keep at least one host powered on when cluster is empty
        continue;
      }
      try {
        await setHostPowerStatus(h.hostId, 'OFF', actor);
        hostsPoweredOff.push(h.hostId);
      } catch {
        // Host not empty or already changed concurrently
      }
    }
  }

  const actualWatts = hostsPoweredOff.length * SYSTEM_CONFIG.infrastructure.host.idlePowerWatts;
  const actualKwhDay = roundTo((actualWatts * 24) / 1000, 2);
  const actualInrDay = roundTo(
    actualKwhDay * SYSTEM_CONFIG.infrastructure.host.electricityCostPerKwh,
    2
  );

  await recordEvent({
    eventType: 'CONSOLIDATION_COMPLETED',
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    message: `Consolidation completed: ${executedMoves.length} VM(s) migrated, ${hostsPoweredOff.length} host(s) powered off, est. ${actualKwhDay} kWh/day saved.`,
    metadata: {
      executedMoves: executedMoves.length,
      failedMoves: failedMoves.length,
      hostsPoweredOff,
      estimatedWattsSaved: actualWatts,
      estimatedKwhPerDaySaved: actualKwhDay,
      estimatedInrPerDaySaved: actualInrDay,
    },
  });

  return {
    dryRun: false,
    plannedMoves: plan.moves,
    executedMoves,
    failedMoves,
    hostsToPowerOff: plan.hostsToPowerOff,
    hostsPoweredOff,
    estimatedWattsSaved: actualWatts,
    estimatedKwhPerDaySaved: actualKwhDay,
    estimatedInrPerDaySaved: actualInrDay,
    message: `Consolidated ${executedMoves.length} VM(s) and powered off ${hostsPoweredOff.length} empty host(s) (est. ${actualKwhDay} kWh/day saved).`,
  };
}
