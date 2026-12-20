import { describe, expect, it } from 'vitest';
import {
  createAutoScalingGroupSchema,
  createVmSchema,
  eventFilterSchema,
  registerSchema,
  updateHostPowerSchema,
  updateSettingsSchema,
} from '@/lib/validators';
import { selectHostForPlacement } from '@/services/placementService';
import { calculateVmBillingFromEvents } from '@/services/billingService';
import { computeConsolidationPlan } from '@/services/consolidationService';

describe('QA Edge Cases', () => {
  it('rejects negative, zero, float, and oversized VM CPU/RAM requests', () => {
    expect(createVmSchema.safeParse({ name: 'bad', cpu: 0, ram: 4, osImageId: 'ubuntu-24-04' }).success).toBe(false);
    expect(createVmSchema.safeParse({ name: 'bad', cpu: -2, ram: 4, osImageId: 'ubuntu-24-04' }).success).toBe(false);
    expect(createVmSchema.safeParse({ name: 'bad', cpu: 2.5, ram: 4, osImageId: 'ubuntu-24-04' }).success).toBe(false);
    expect(createVmSchema.safeParse({ name: 'bad', cpu: 25, ram: 4, osImageId: 'ubuntu-24-04' }).success).toBe(false);
    expect(createVmSchema.safeParse({ name: 'bad', cpu: 2, ram: 0, osImageId: 'ubuntu-24-04' }).success).toBe(false);
    expect(createVmSchema.safeParse({ name: 'bad', cpu: 2, ram: 33, osImageId: 'ubuntu-24-04' }).success).toBe(false);
    expect(createVmSchema.safeParse({ name: 'a', cpu: 2, ram: 4, osImageId: 'ubuntu-24-04' }).success).toBe(false);
    expect(createVmSchema.safeParse({ name: 'bad name!', cpu: 2, ram: 4, osImageId: 'ubuntu-24-04' }).success).toBe(false);
  });

  it('rejects weak passwords and invalid emails during registration', () => {
    expect(registerSchema.safeParse({ name: 'Al', email: 'not-an-email', password: 'Password123' }).success).toBe(false);
    expect(registerSchema.safeParse({ name: 'Al', email: 'a@b.com', password: 'short' }).success).toBe(false);
  });

  it('validates settings, host power, auto-scaling, and event filters strictly', () => {
    expect(updateSettingsSchema.safeParse({ placementPolicy: 'RANDOM' }).success).toBe(false);
    expect(updateHostPowerSchema.safeParse({ powerStatus: 'REBOOT' }).success).toBe(false);
    expect(
      createAutoScalingGroupSchema.safeParse({
        name: 'asg',
        osImageId: 'ubuntu-24-04',
        cpuPerInstance: 2,
        ramPerInstance: 4,
        cpuThresholdPct: 120,
        maxInstances: 3,
      }).success
    ).toBe(false);
    expect(eventFilterSchema.safeParse({ eventType: 'FAKE_EVENT' }).success).toBe(false);
    expect(eventFilterSchema.safeParse({ limit: 5000 }).success).toBe(false);
  });

  it('rejects placement when host has CPU free and another host has RAM free (fragmentation)', () => {
    const hosts = [
      { hostId: 'host-01', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 4, allocatedRam: 28, powerStatus: 'ON' as const }, // 20 vCPU, 4 GB RAM free
      { hostId: 'host-02', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 20, allocatedRam: 4, powerStatus: 'ON' as const }, // 4 vCPU, 28 GB RAM free
    ];

    const res = selectHostForPlacement(hosts, { cpu: 12, ram: 16, policy: 'BEST_FIT' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('INSUFFICIENT_COMBINED');
    }
  });

  it('handles out-of-order billing events deterministically without negative hours', () => {
    const vm = { vmId: 'vm-ooo', vmName: 'ooo', status: 'STOPPED' as const, cpu: 2, ram: 4 };
    const res = calculateVmBillingFromEvents(vm, [
      { eventId: 'e-stop', eventType: 'VM_STOPPED', vmId: 'vm-ooo', timestamp: new Date('2026-12-20T12:00:00Z') },
      { eventId: 'e-start', eventType: 'VM_CREATED', vmId: 'vm-ooo', timestamp: new Date('2026-12-20T10:00:00Z') },
    ]);
    expect(res.runningHours).toBeCloseTo(2, 5);
    expect(res.totalCharge).toBeCloseTo(16, 4); // (2*2*3)+(4*2*0.5) = 12 + 4
  });

  it('leaves at least one host ON during consolidation when cluster has zero running VMs', () => {
    const hosts = [
      { hostId: 'host-01', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 0, allocatedRam: 0, powerStatus: 'ON' as const },
      { hostId: 'host-02', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 0, allocatedRam: 0, powerStatus: 'ON' as const },
      { hostId: 'host-03', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 0, allocatedRam: 0, powerStatus: 'ON' as const },
      { hostId: 'host-04', virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 0, allocatedRam: 0, powerStatus: 'ON' as const },
    ];
    const plan = computeConsolidationPlan(hosts, []);
    expect(plan.hostsToPowerOff).toEqual(['host-02', 'host-03', 'host-04']);
    expect(plan.hostsToPowerOff).not.toContain('host-01');
  });
});
