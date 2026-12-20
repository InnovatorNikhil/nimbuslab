import { describe, expect, it } from 'vitest';
import { calculateVmBillingFromEvents } from '@/services/billingService';

describe('Event-Sourced Billing Calculator', () => {
  it('matches specification example: 4 vCPU, 8 GB RAM running 2 hours = ₹32', () => {
    const vm = {
      vmId: 'vm-spec',
      vmName: 'spec-vm',
      status: 'STOPPED' as const,
      cpu: 4,
      ram: 8,
    };

    const result = calculateVmBillingFromEvents(vm, [
      {
        eventId: 'evt-1',
        eventType: 'VM_CREATED',
        vmId: 'vm-spec',
        timestamp: new Date('2026-12-20T10:00:00Z'),
        metadata: { cpu: 4, ram: 8 },
      },
      {
        eventId: 'evt-2',
        eventType: 'VM_STOPPED',
        vmId: 'vm-spec',
        timestamp: new Date('2026-12-20T12:00:00Z'),
      },
    ]);

    expect(result.runningHours).toBeCloseTo(2, 5);
    expect(result.cpuCharge).toBeCloseTo(24, 4);
    expect(result.ramCharge).toBeCloseTo(8, 4);
    expect(result.totalCharge).toBeCloseTo(32, 4);
    expect(result.intervals).toHaveLength(1);
    expect(result.intervals[0].isOpen).toBe(false);
  });

  it('excludes stopped periods and sums multiple running intervals accurately', () => {
    const vm = {
      vmId: 'vm-multi',
      vmName: 'multi-interval-vm',
      status: 'TERMINATED' as const,
      cpu: 4,
      ram: 8,
    };

    const result = calculateVmBillingFromEvents(vm, [
      // Interval 1: 10:00 -> 11:00 (1 hour = ₹16)
      {
        eventId: 'e1',
        eventType: 'VM_CREATED',
        vmId: 'vm-multi',
        timestamp: new Date('2026-12-20T10:00:00Z'),
        metadata: { cpu: 4, ram: 8 },
      },
      {
        eventId: 'e2',
        eventType: 'VM_STOPPED',
        vmId: 'vm-multi',
        timestamp: new Date('2026-12-20T11:00:00Z'),
      },
      // Stopped gap: 11:00 -> 15:00 (4 hours MUST NOT be billed!)
      // Interval 2: 15:00 -> 16:30 (1.5 hours = ₹24)
      {
        eventId: 'e3',
        eventType: 'VM_STARTED',
        vmId: 'vm-multi',
        timestamp: new Date('2026-12-20T15:00:00Z'),
        metadata: { cpu: 4, ram: 8 },
      },
      {
        eventId: 'e4',
        eventType: 'VM_TERMINATED',
        vmId: 'vm-multi',
        timestamp: new Date('2026-12-20T16:30:00Z'),
      },
    ]);

    expect(result.runningHours).toBeCloseTo(2.5, 5);
    expect(result.cpuCharge).toBeCloseTo(30, 4); // 4 * 2.5 * 3
    expect(result.ramCharge).toBeCloseTo(10, 4); // 8 * 2.5 * 0.5
    expect(result.totalCharge).toBeCloseTo(40, 4);
    expect(result.intervals).toHaveLength(2);
  });

  it('prevents double counting duplicate VM_STARTED events', () => {
    const vm = {
      vmId: 'vm-dup',
      vmName: 'dup-vm',
      status: 'STOPPED' as const,
      cpu: 2,
      ram: 4,
    };

    const result = calculateVmBillingFromEvents(vm, [
      {
        eventId: 's1',
        eventType: 'VM_CREATED',
        vmId: 'vm-dup',
        timestamp: new Date('2026-12-20T10:00:00Z'),
      },
      // Duplicate start while already open — must be ignored!
      {
        eventId: 's1',
        eventType: 'VM_STARTED',
        vmId: 'vm-dup',
        timestamp: new Date('2026-12-20T10:15:00Z'),
      },
      {
        eventId: 'e1',
        eventType: 'VM_STOPPED',
        vmId: 'vm-dup',
        timestamp: new Date('2026-12-20T11:00:00Z'),
      },
    ]);

    expect(result.intervals).toHaveLength(1);
    expect(result.runningHours).toBeCloseTo(1, 5);
    expect(result.totalCharge).toBeCloseTo(8, 4); // (2*3) + (4*0.5) = 8
  });

  it('accrues open interval charge up to provided UTC asOf timestamp', () => {
    const vm = {
      vmId: 'vm-open',
      vmName: 'open-vm',
      status: 'RUNNING' as const,
      cpu: 2,
      ram: 4,
    };

    const result = calculateVmBillingFromEvents(
      vm,
      [
        {
          eventId: 'open-1',
          eventType: 'VM_CREATED',
          vmId: 'vm-open',
          timestamp: new Date('2026-12-20T08:00:00Z'),
        },
      ],
      new Date('2026-12-20T10:00:00Z')
    );

    expect(result.runningHours).toBeCloseTo(2, 5);
    expect(result.totalCharge).toBeCloseTo(16, 4);
    expect(result.intervals[0].isOpen).toBe(true);
  });

  it('ignores orphan terminate event on an already-stopped VM', () => {
    const vm = {
      vmId: 'vm-orphan',
      vmName: 'orphan-vm',
      status: 'TERMINATED' as const,
      cpu: 2,
      ram: 4,
    };

    const result = calculateVmBillingFromEvents(vm, [
      {
        eventId: 'a1',
        eventType: 'VM_CREATED',
        vmId: 'vm-orphan',
        timestamp: new Date('2026-12-20T10:00:00Z'),
      },
      {
        eventId: 'a2',
        eventType: 'VM_STOPPED',
        vmId: 'vm-orphan',
        timestamp: new Date('2026-12-20T11:00:00Z'),
      },
      {
        eventId: 'a3',
        eventType: 'VM_TERMINATED',
        vmId: 'vm-orphan',
        timestamp: new Date('2026-12-20T18:00:00Z'),
      },
    ]);

    expect(result.runningHours).toBeCloseTo(1, 5);
    expect(result.totalCharge).toBeCloseTo(8, 4);
  });
});
