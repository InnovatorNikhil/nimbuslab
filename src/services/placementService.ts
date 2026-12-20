import type { HostPowerStatus, PlacementPolicy } from '@/config/systemConfig';

export interface HostCapacitySnapshot {
  hostId: string;
  name?: string;
  virtualCpuCapacity: number;
  physicalRamGb: number;
  allocatedCpu: number;
  allocatedRam: number;
  powerStatus: HostPowerStatus;
}

export interface PlacementRequest {
  cpu: number;
  ram: number;
  policy: PlacementPolicy;
  excludeHostIds?: string[];
}

export interface PlacementSuccess {
  ok: true;
  host: HostCapacitySnapshot;
  policyUsed: PlacementPolicy;
  remainingCpuAfter: number;
  remainingRamAfter: number;
  eligibleHostCount: number;
  reason: string;
}

export interface PlacementFailure {
  ok: false;
  policyUsed: PlacementPolicy;
  reason: string;
  code: 'NO_ACTIVE_HOSTS' | 'INSUFFICIENT_CPU' | 'INSUFFICIENT_RAM' | 'INSUFFICIENT_COMBINED';
}

export type PlacementResult = PlacementSuccess | PlacementFailure;

export function getAvailableResources(host: HostCapacitySnapshot): {
  availableCpu: number;
  availableRam: number;
} {
  return {
    availableCpu: Math.max(0, host.virtualCpuCapacity - host.allocatedCpu),
    availableRam: Math.max(0, host.physicalRamGb - host.allocatedRam),
  };
}

/**
 * Generates an exact, human-readable rejection reason when no host can satisfy (cpu, ram).
 * Example: "No host has 12 GB available RAM."
 */
function buildRejectionReason(
  hosts: HostCapacitySnapshot[],
  cpuReq: number,
  ramReq: number
): Omit<PlacementFailure, 'ok' | 'policyUsed'> {
  const activeHosts = hosts.filter((h) => h.powerStatus === 'ON');

  if (activeHosts.length === 0) {
    return {
      code: 'NO_ACTIVE_HOSTS',
      reason: 'No powered-on physical hosts are available for VM placement.',
    };
  }

  let bestCpuHost = activeHosts[0];
  let bestCpu = getAvailableResources(bestCpuHost).availableCpu;
  let bestRamHost = activeHosts[0];
  let bestRam = getAvailableResources(bestRamHost).availableRam;

  for (const host of activeHosts) {
    const { availableCpu, availableRam } = getAvailableResources(host);
    if (availableCpu > bestCpu) {
      bestCpu = availableCpu;
      bestCpuHost = host;
    }
    if (availableRam > bestRam) {
      bestRam = availableRam;
      bestRamHost = host;
    }
  }

  const anyHasCpu = bestCpu >= cpuReq;
  const anyHasRam = bestRam >= ramReq;

  if (!anyHasRam && anyHasCpu) {
    return {
      code: 'INSUFFICIENT_RAM',
      reason: `No host has ${ramReq} GB available RAM. Maximum available RAM on a powered-on host is ${bestRam} GB (${bestRamHost.hostId}).`,
    };
  }

  if (!anyHasCpu && anyHasRam) {
    return {
      code: 'INSUFFICIENT_CPU',
      reason: `No host has ${cpuReq} available vCPU. Maximum available vCPU on a powered-on host is ${bestCpu} vCPU (${bestCpuHost.hostId}).`,
    };
  }

  if (!anyHasCpu && !anyHasRam) {
    return {
      code: 'INSUFFICIENT_COMBINED',
      reason: `No host has ${cpuReq} available vCPU and ${ramReq} GB available RAM (max available: ${bestCpu} vCPU on ${bestCpuHost.hostId}, ${bestRam} GB RAM on ${bestRamHost.hostId}).`,
    };
  }

  return {
    code: 'INSUFFICIENT_COMBINED',
    reason: `No single powered-on host can simultaneously satisfy ${cpuReq} vCPU and ${ramReq} GB available RAM.`,
  };
}

/**
 * Pure, deterministic VM Placement Engine.
 *
 * BEST_FIT:
 *   1. Filter to powered-on hosts with sufficient available CPU and RAM.
 *   2. Sort by:
 *      - ascending remaining RAM after allocation (tightest RAM packing)
 *      - ascending remaining CPU after allocation (tie-breaker)
 *      - ascending hostId (deterministic tie-breaker)
 *
 * FIRST_FIT:
 *   1. Sort all hosts deterministically by hostId ascending.
 *   2. Select the first powered-on host with sufficient available CPU and RAM.
 */
export function selectHostForPlacement(
  hosts: HostCapacitySnapshot[],
  request: PlacementRequest
): PlacementResult {
  const { cpu, ram, policy, excludeHostIds = [] } = request;
  const excluded = new Set(excludeHostIds);

  const candidatePool = hosts
    .filter((h) => !excluded.has(h.hostId))
    .slice()
    .sort((a, b) => a.hostId.localeCompare(b.hostId));

  const eligible = candidatePool.filter((h) => {
    if (h.powerStatus !== 'ON') return false;
    const { availableCpu, availableRam } = getAvailableResources(h);
    return availableCpu >= cpu && availableRam >= ram;
  });

  if (eligible.length === 0) {
    const failure = buildRejectionReason(candidatePool, cpu, ram);
    return {
      ok: false,
      policyUsed: policy,
      ...failure,
    };
  }

  if (policy === 'FIRST_FIT') {
    const chosen = eligible[0];
    const { availableCpu, availableRam } = getAvailableResources(chosen);
    const remainingCpuAfter = availableCpu - cpu;
    const remainingRamAfter = availableRam - ram;
    const skipped = candidatePool.findIndex((h) => h.hostId === chosen.hostId);

    return {
      ok: true,
      host: chosen,
      policyUsed: 'FIRST_FIT',
      remainingCpuAfter,
      remainingRamAfter,
      eligibleHostCount: eligible.length,
      reason: `Selected ${chosen.hostId} via FIRST_FIT (first eligible host in deterministic order after checking ${skipped + 1} host(s); leaves ${remainingRamAfter} GB RAM and ${remainingCpuAfter} vCPU free).`,
    };
  }

  // BEST_FIT
  const ranked = eligible
    .map((host) => {
      const { availableCpu, availableRam } = getAvailableResources(host);
      return {
        host,
        remainingRamAfter: availableRam - ram,
        remainingCpuAfter: availableCpu - cpu,
      };
    })
    .sort((a, b) => {
      if (a.remainingRamAfter !== b.remainingRamAfter) {
        return a.remainingRamAfter - b.remainingRamAfter;
      }
      if (a.remainingCpuAfter !== b.remainingCpuAfter) {
        return a.remainingCpuAfter - b.remainingCpuAfter;
      }
      return a.host.hostId.localeCompare(b.host.hostId);
    });

  const best = ranked[0];
  return {
    ok: true,
    host: best.host,
    policyUsed: 'BEST_FIT',
    remainingCpuAfter: best.remainingCpuAfter,
    remainingRamAfter: best.remainingRamAfter,
    eligibleHostCount: eligible.length,
    reason: `Selected ${best.host.hostId} via BEST_FIT: leaves ${best.remainingRamAfter} GB RAM and ${best.remainingCpuAfter} vCPU remaining (tightest feasible fit among ${eligible.length} eligible host(s)).`,
  };
}
