import { describe, expect, it } from 'vitest';
import {
  selectHostForPlacement,
  type HostCapacitySnapshot,
} from '@/services/placementService';

function makeHost(
  hostId: string,
  allocatedCpu: number,
  allocatedRam: number,
  powerStatus: 'ON' | 'OFF' = 'ON'
): HostCapacitySnapshot {
  return {
    hostId,
    name: `nimbus-node-${hostId}`,
    virtualCpuCapacity: 24,
    physicalRamGb: 32,
    allocatedCpu,
    allocatedRam,
    powerStatus,
  };
}

describe('VM Placement Engine', () => {
  it('BEST_FIT selects the host leaving the least remaining RAM', () => {
    const hosts = [
      makeHost('host-01', 4, 8),   // 24 GB free
      makeHost('host-02', 8, 22),  // 10 GB free -> leaves 2 GB (tightest)
      makeHost('host-03', 8, 16),  // 16 GB free -> leaves 8 GB
      makeHost('host-04', 0, 0),   // 32 GB free
    ];

    const result = selectHostForPlacement(hosts, { cpu: 4, ram: 8, policy: 'BEST_FIT' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.host.hostId).toBe('host-02');
      expect(result.remainingRamAfter).toBe(2);
      expect(result.policyUsed).toBe('BEST_FIT');
      expect(result.reason).toContain('BEST_FIT');
    }
  });

  it('BEST_FIT uses remaining CPU as first tie-breaker when remaining RAM ties', () => {
    const hosts = [
      makeHost('host-01', 4, 20),  // 20 vCPU free, 12 GB free
      makeHost('host-02', 16, 20), // 8 vCPU free, 12 GB free -> tighter CPU!
    ];

    const result = selectHostForPlacement(hosts, { cpu: 4, ram: 8, policy: 'BEST_FIT' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.host.hostId).toBe('host-02');
      expect(result.remainingCpuAfter).toBe(4);
    }
  });

  it('BEST_FIT uses deterministic hostId tie-breaker when both RAM and CPU tie', () => {
    const hosts = [
      makeHost('host-03', 8, 16),
      makeHost('host-01', 8, 16),
      makeHost('host-02', 8, 16),
    ];

    const result = selectHostForPlacement(hosts, { cpu: 4, ram: 8, policy: 'BEST_FIT' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.host.hostId).toBe('host-01');
    }
  });

  it('FIRST_FIT selects the first eligible host in deterministic hostId order', () => {
    const hosts = [
      makeHost('host-04', 0, 0),
      makeHost('host-02', 20, 20), // not enough CPU (4 free < 6)
      makeHost('host-03', 8, 12),  // eligible -> chosen
      makeHost('host-01', 2, 28),  // not enough RAM (4 free < 8)
    ];

    const result = selectHostForPlacement(hosts, { cpu: 6, ram: 8, policy: 'FIRST_FIT' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.host.hostId).toBe('host-03');
      expect(result.policyUsed).toBe('FIRST_FIT');
    }
  });

  it('skips powered-off hosts', () => {
    const hosts = [
      makeHost('host-01', 0, 0, 'OFF'),
      makeHost('host-02', 8, 8, 'ON'),
    ];

    const result = selectHostForPlacement(hosts, { cpu: 4, ram: 8, policy: 'FIRST_FIT' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.host.hostId).toBe('host-02');
    }
  });

  it('returns exact RAM deficit rejection reason when no host has enough RAM', () => {
    const hosts = [
      makeHost('host-01', 0, 24), // 8 GB free
      makeHost('host-02', 0, 26), // 6 GB free
    ];

    const result = selectHostForPlacement(hosts, { cpu: 4, ram: 12, policy: 'BEST_FIT' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('INSUFFICIENT_RAM');
      expect(result.reason).toContain('No host has 12 GB available RAM');
      expect(result.reason).toContain('8 GB (host-01)');
    }
  });

  it('returns exact CPU deficit rejection reason when no host has enough vCPU', () => {
    const hosts = [
      makeHost('host-01', 20, 0), // 4 vCPU free
      makeHost('host-02', 18, 0), // 6 vCPU free
    ];

    const result = selectHostForPlacement(hosts, { cpu: 10, ram: 4, policy: 'BEST_FIT' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('INSUFFICIENT_CPU');
      expect(result.reason).toContain('No host has 10 available vCPU');
    }
  });

  it('rejects when all hosts are powered OFF', () => {
    const hosts = [makeHost('host-01', 0, 0, 'OFF'), makeHost('host-02', 0, 0, 'OFF')];
    const result = selectHostForPlacement(hosts, { cpu: 2, ram: 4, policy: 'BEST_FIT' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('NO_ACTIVE_HOSTS');
    }
  });

  it('rejects request exceeding single-host 24 vCPU or 32 GB RAM capacity', () => {
    const hosts = [makeHost('host-01', 0, 0), makeHost('host-02', 0, 0)];
    const cpuFail = selectHostForPlacement(hosts, { cpu: 25, ram: 4, policy: 'BEST_FIT' });
    const ramFail = selectHostForPlacement(hosts, { cpu: 2, ram: 33, policy: 'BEST_FIT' });
    expect(cpuFail.ok).toBe(false);
    expect(ramFail.ok).toBe(false);
  });

  it('supports excludeHostIds (used during restart migration checks)', () => {
    const hosts = [makeHost('host-01', 0, 0), makeHost('host-02', 8, 8)];
    const result = selectHostForPlacement(hosts, {
      cpu: 4,
      ram: 8,
      policy: 'FIRST_FIT',
      excludeHostIds: ['host-01'],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.host.hostId).toBe('host-02');
    }
  });
});
