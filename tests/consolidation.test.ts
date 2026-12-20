import { describe, expect, it } from 'vitest';
import { computeConsolidationPlan } from '@/services/consolidationService';
import { recommendVmRuleBased } from '@/services/aiRecommendService';

describe('Bonus A: Workload Consolidation Planner', () => {
  it('packs scattered small VMs onto host-01 and identifies empty hosts for power-off', () => {
    const hosts = [
      { hostId: 'host-01', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 4, allocatedRam: 8, powerStatus: 'ON' as const },
      { hostId: 'host-02', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 4, allocatedRam: 8, powerStatus: 'ON' as const },
      { hostId: 'host-03', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 4, allocatedRam: 8, powerStatus: 'ON' as const },
      { hostId: 'host-04', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 0, allocatedRam: 0, powerStatus: 'ON' as const },
    ];
    const vms = [
      { vmId: 'vm-1', name: 'a', hostId: 'host-01', cpu: 4, ram: 8 },
      { vmId: 'vm-2', name: 'b', hostId: 'host-02', cpu: 4, ram: 8 },
      { vmId: 'vm-3', name: 'c', hostId: 'host-03', cpu: 4, ram: 8 },
    ];

    const plan = computeConsolidationPlan(hosts, vms);
    expect(plan.moves.length).toBeGreaterThanOrEqual(2);
    expect(plan.hostsToPowerOff).toEqual(['host-02', 'host-03', 'host-04']);
    expect(plan.estimatedWattsSaved).toBe(450);
    expect(plan.estimatedKwhPerDaySaved).toBeGreaterThan(0);
  });

  it('never packs beyond host capacity when workloads exceed a single host', () => {
    const hosts = [
      { hostId: 'host-01', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 12, allocatedRam: 24, powerStatus: 'ON' as const },
      { hostId: 'host-02', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 12, allocatedRam: 24, powerStatus: 'ON' as const },
    ];
    const vms = [
      { vmId: 'vm-1', name: 'big-1', hostId: 'host-01', cpu: 12, ram: 24 },
      { vmId: 'vm-2', name: 'big-2', hostId: 'host-02', cpu: 12, ram: 24 },
    ];

    const plan = computeConsolidationPlan(hosts, vms);
    expect(plan.moves).toHaveLength(0);
    expect(plan.hostsToPowerOff).toHaveLength(0);
  });
});

describe('Bonus D: AI Sizing Assistant (Rule-Based)', () => {
  it('recommends scaled Ubuntu 24.04 configuration for a Python lab of 40 students', () => {
    const rec = recommendVmRuleBased('I need a Linux machine for a Python lab of 40 students.');
    expect(rec.osImageId).toBe('ubuntu-24-04');
    expect(rec.cpu).toBeGreaterThanOrEqual(6);
    expect(rec.cpu).toBeLessThanOrEqual(24);
    expect(rec.ram).toBeGreaterThanOrEqual(12);
    expect(rec.ram).toBeLessThanOrEqual(32);
    expect(rec.provider).toBe('RULE_BASED');
    expect(rec.estimatedHourlyCost).toBeGreaterThan(0);
  });

  it('recommends Debian 12 for database workloads and Rocky Linux 9 for CI/CD', () => {
    const dbRec = recommendVmRuleBased('PostgreSQL database server for analytics');
    expect(dbRec.osImageId).toBe('debian-12');

    const devopsRec = recommendVmRuleBased('Enterprise Jenkins CI/CD runner on RHEL');
    expect(devopsRec.osImageId).toBe('rocky-linux-9');
  });
});
