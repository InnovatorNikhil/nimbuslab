import mongoose from 'mongoose';
import {
  SYSTEM_CONFIG,
  VM_LIFECYCLE_BILLING_EVENTS,
  type EventType,
  type VmLifecycleStatus,
} from '@/config/systemConfig';
import { AppError } from '@/lib/apiResponse';
import { connectDB } from '@/lib/db';
import { generateShortId, roundTo } from '@/lib/utils';
import { BillingRecordModel } from '@/models/BillingRecord';
import { EventModel } from '@/models/Event';
import { UserModel } from '@/models/User';
import { VirtualMachineModel } from '@/models/VirtualMachine';
import type { BillingIntervalDTO, TenantBillingDTO, VmBillingDTO } from '@/types';

export interface BillingLifecycleEventInput {
  eventId: string;
  eventType: EventType;
  vmId: string;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

export interface VmBillingMetaInput {
  vmId: string;
  vmName: string;
  status: VmLifecycleStatus;
  cpu: number;
  ram: number;
}

export interface BillingCalculationRates {
  cpuPerVcpuHour: number;
  ramPerGbHour: number;
}

const DEFAULT_RATES: BillingCalculationRates = {
  cpuPerVcpuHour: SYSTEM_CONFIG.billing.cpuPerVcpuHour,
  ramPerGbHour: SYSTEM_CONFIG.billing.ramPerGbHour,
};

/**
 * PURE, DETERMINISTIC Event-Sourced Billing Calculator.
 *
 * Replays chronological VM lifecycle events in UTC:
 *   - Opens a billable interval on VM_CREATED or VM_STARTED.
 *   - Closes the open interval on VM_STOPPED or VM_TERMINATED.
 *   - Never charges stopped intervals.
 *   - Never charges from VM creation time when a VM was stopped and restarted.
 *   - Deduplicates by startEventId to guarantee zero double counting.
 *   - If an interval is still open (VM currently RUNNING), computes accrued charge up to `asOf`.
 */
export function calculateVmBillingFromEvents(
  vm: VmBillingMetaInput,
  events: BillingLifecycleEventInput[],
  asOf: Date = new Date(),
  rates: BillingCalculationRates = DEFAULT_RATES
): VmBillingDTO {
  const ordered = events
    .filter((e) => e.vmId === vm.vmId && VM_LIFECYCLE_BILLING_EVENTS.includes(e.eventType))
    .slice()
    .sort((a, b) => {
      const diff = a.timestamp.getTime() - b.timestamp.getTime();
      if (diff !== 0) return diff;
      // Deterministic tie-breaker if timestamps match
      const order: Partial<Record<EventType, number>> = {
        VM_CREATED: 0,
        VM_STARTED: 1,
        VM_STOPPED: 2,
        VM_TERMINATED: 3,
      };
      return (order[a.eventType] ?? 9) - (order[b.eventType] ?? 9);
    });

  const intervals: BillingIntervalDTO[] = [];
  const seenStartEventIds = new Set<string>();

  let openStart: {
    eventId: string;
    startedAt: Date;
    cpu: number;
    ram: number;
  } | null = null;

  const pushInterval = (
    start: { eventId: string; startedAt: Date; cpu: number; ram: number },
    endEventId: string | null,
    endedAt: Date,
    isOpen: boolean
  ): void => {
    const durationMs = Math.max(0, endedAt.getTime() - start.startedAt.getTime());
    const durationHours = durationMs / 3_600_000;
    const cpuCharge = roundTo(
      start.cpu * durationHours * rates.cpuPerVcpuHour,
      SYSTEM_CONFIG.billing.precisionDecimals
    );
    const ramCharge = roundTo(
      start.ram * durationHours * rates.ramPerGbHour,
      SYSTEM_CONFIG.billing.precisionDecimals
    );
    const totalCharge = roundTo(cpuCharge + ramCharge, SYSTEM_CONFIG.billing.precisionDecimals);

    intervals.push({
      startEventId: start.eventId,
      endEventId,
      vmId: vm.vmId,
      vmName: vm.vmName,
      startedAt: start.startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      isOpen,
      durationHours: roundTo(durationHours, 6),
      cpuAllocated: start.cpu,
      ramAllocated: start.ram,
      cpuRate: rates.cpuPerVcpuHour,
      ramRate: rates.ramPerGbHour,
      cpuCharge,
      ramCharge,
      totalCharge,
    });
  };

  for (const event of ordered) {
    if (event.eventType === 'VM_CREATED' || event.eventType === 'VM_STARTED') {
      // Prevent double-counting duplicate start events or overlapping open intervals
      if (openStart !== null || seenStartEventIds.has(event.eventId)) {
        continue;
      }
      seenStartEventIds.add(event.eventId);

      const metaCpu =
        typeof event.metadata?.cpu === 'number' && event.metadata.cpu > 0
          ? event.metadata.cpu
          : vm.cpu;
      const metaRam =
        typeof event.metadata?.ram === 'number' && event.metadata.ram > 0
          ? event.metadata.ram
          : vm.ram;

      openStart = {
        eventId: event.eventId,
        startedAt: event.timestamp,
        cpu: metaCpu,
        ram: metaRam,
      };
    } else if (event.eventType === 'VM_STOPPED' || event.eventType === 'VM_TERMINATED') {
      if (openStart === null) {
        // Ignore orphan stop/terminate events (e.g., terminating an already stopped VM)
        continue;
      }
      pushInterval(openStart, event.eventId, event.timestamp, false);
      openStart = null;
    }
  }

  // Open running interval accrues up to current UTC timestamp
  if (openStart !== null) {
    const endTime = asOf.getTime() >= openStart.startedAt.getTime() ? asOf : openStart.startedAt;
    pushInterval(openStart, null, endTime, true);
  }

  const runningHours = roundTo(
    intervals.reduce((sum, i) => sum + i.durationHours, 0),
    6
  );
  const cpuCharge = roundTo(
    intervals.reduce((sum, i) => sum + i.cpuCharge, 0),
    SYSTEM_CONFIG.billing.precisionDecimals
  );
  const ramCharge = roundTo(
    intervals.reduce((sum, i) => sum + i.ramCharge, 0),
    SYSTEM_CONFIG.billing.precisionDecimals
  );
  const totalCharge = roundTo(cpuCharge + ramCharge, SYSTEM_CONFIG.billing.precisionDecimals);

  return {
    vmId: vm.vmId,
    vmName: vm.vmName,
    status: vm.status,
    cpu: vm.cpu,
    ram: vm.ram,
    runningHours,
    cpuCharge,
    ramCharge,
    totalCharge,
    intervals,
  };
}

/**
 * Persists newly closed running intervals into BillingRecord idempotently
 * (guarded by unique startEventId index to guarantee zero double counting).
 */
export async function syncClosedBillingRecordsForVm(
  tenantId: mongoose.Types.ObjectId,
  vm: VmBillingMetaInput,
  session?: mongoose.ClientSession
): Promise<void> {
  const query = EventModel.find({
    vmId: vm.vmId,
    eventType: { $in: VM_LIFECYCLE_BILLING_EVENTS },
  })
    .sort({ timestamp: 1, _id: 1 })
    .lean();

  if (session) query.session(session);
  const events = await query;

  const calculated = calculateVmBillingFromEvents(
    vm,
    events.map((e) => ({
      eventId: e.eventId,
      eventType: e.eventType,
      vmId: e.vmId ?? vm.vmId,
      timestamp: e.timestamp,
      metadata: (e.metadata as Record<string, unknown>) ?? {},
    }))
  );

  const closedIntervals = calculated.intervals.filter((i) => !i.isOpen && i.endEventId);
  if (closedIntervals.length === 0) return;

  await BillingRecordModel.bulkWrite(
    closedIntervals.map((interval) => ({
      updateOne: {
        filter: { startEventId: interval.startEventId },
        update: {
          $setOnInsert: {
            recordId: generateShortId('bill'),
            tenantId,
            vmId: vm.vmId,
            vmName: vm.vmName,
            startEventId: interval.startEventId,
            endEventId: interval.endEventId!,
            startedAt: new Date(interval.startedAt),
            endedAt: new Date(interval.endedAt),
            durationHours: interval.durationHours,
            cpuAllocated: interval.cpuAllocated,
            ramAllocated: interval.ramAllocated,
            cpuRate: interval.cpuRate,
            ramRate: interval.ramRate,
            cpuCharge: interval.cpuCharge,
            ramCharge: interval.ramCharge,
            totalCharge: interval.totalCharge,
          },
        },
        upsert: true,
      },
    })),
    session ? { session } : undefined
  );
}

/**
 * Computes full, reproducible billing summary for a tenant from the persistent Event log.
 */
export async function getTenantBilling(
  tenantId: string,
  asOf: Date = new Date()
): Promise<TenantBillingDTO> {
  await connectDB();

  const user = await UserModel.findById(tenantId).select('_id name email').lean();
  if (!user) {
    throw new AppError(`Tenant not found: ${tenantId}`, 404, 'TENANT_NOT_FOUND');
  }

  const vms = await VirtualMachineModel.find({ tenantId: user._id })
    .sort({ createdAt: -1 })
    .lean();

  const vmIds = vms.map((v) => v.vmId);
  const events =
    vmIds.length > 0
      ? await EventModel.find({
          vmId: { $in: vmIds },
          eventType: { $in: VM_LIFECYCLE_BILLING_EVENTS },
        })
          .sort({ timestamp: 1, _id: 1 })
          .lean()
      : [];

  const eventsByVm = new Map<string, BillingLifecycleEventInput[]>();
  for (const e of events) {
    if (!e.vmId) continue;
    const list = eventsByVm.get(e.vmId) ?? [];
    list.push({
      eventId: e.eventId,
      eventType: e.eventType,
      vmId: e.vmId,
      timestamp: e.timestamp,
      metadata: (e.metadata as Record<string, unknown>) ?? {},
    });
    eventsByVm.set(e.vmId, list);
  }

  const perVm: VmBillingDTO[] = vms.map((vm) =>
    calculateVmBillingFromEvents(
      {
        vmId: vm.vmId,
        vmName: vm.name,
        status: vm.status,
        cpu: vm.cpu,
        ram: vm.ram,
      },
      eventsByVm.get(vm.vmId) ?? [],
      asOf
    )
  );

  const history: BillingIntervalDTO[] = perVm
    .flatMap((v) => v.intervals)
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  const runningHours = roundTo(
    perVm.reduce((sum, v) => sum + v.runningHours, 0),
    6
  );
  const cpuCharge = roundTo(
    perVm.reduce((sum, v) => sum + v.cpuCharge, 0),
    SYSTEM_CONFIG.billing.precisionDecimals
  );
  const ramCharge = roundTo(
    perVm.reduce((sum, v) => sum + v.ramCharge, 0),
    SYSTEM_CONFIG.billing.precisionDecimals
  );
  const totalAmount = roundTo(cpuCharge + ramCharge, SYSTEM_CONFIG.billing.precisionDecimals);

  return {
    tenantId: user._id.toString(),
    tenantName: user.name,
    tenantEmail: user.email,
    currencySymbol: SYSTEM_CONFIG.billing.currencySymbol,
    cpuRate: SYSTEM_CONFIG.billing.cpuPerVcpuHour,
    ramRate: SYSTEM_CONFIG.billing.ramPerGbHour,
    runningHours,
    cpuCharge,
    ramCharge,
    totalAmount,
    perVm,
    history,
    calculatedAt: asOf.toISOString(),
  };
}

/**
 * Computes platform-wide billing totals for the Admin dashboard.
 */
export async function getPlatformBillingSummary(asOf: Date = new Date()): Promise<{
  currencySymbol: string;
  cpuRate: number;
  ramRate: number;
  totalRunningHours: number;
  totalCpuCharges: number;
  totalRamCharges: number;
  totalRevenue: number;
  byTenant: TenantBillingDTO[];
  calculatedAt: string;
}> {
  await connectDB();

  const tenants = await UserModel.find({ role: 'TENANT' }).select('_id').lean();
  const adminsWithVms = await VirtualMachineModel.distinct('tenantId');
  const uniqueIds = Array.from(
    new Set([
      ...tenants.map((t) => t._id.toString()),
      ...adminsWithVms.map((id) => id.toString()),
    ])
  );

  const byTenant = await Promise.all(uniqueIds.map((id) => getTenantBilling(id, asOf)));
  byTenant.sort((a, b) => b.totalAmount - a.totalAmount);

  const totalRunningHours = roundTo(
    byTenant.reduce((sum, t) => sum + t.runningHours, 0),
    6
  );
  const totalCpuCharges = roundTo(
    byTenant.reduce((sum, t) => sum + t.cpuCharge, 0),
    SYSTEM_CONFIG.billing.precisionDecimals
  );
  const totalRamCharges = roundTo(
    byTenant.reduce((sum, t) => sum + t.ramCharge, 0),
    SYSTEM_CONFIG.billing.precisionDecimals
  );
  const totalRevenue = roundTo(
    totalCpuCharges + totalRamCharges,
    SYSTEM_CONFIG.billing.precisionDecimals
  );

  return {
    currencySymbol: SYSTEM_CONFIG.billing.currencySymbol,
    cpuRate: SYSTEM_CONFIG.billing.cpuPerVcpuHour,
    ramRate: SYSTEM_CONFIG.billing.ramPerGbHour,
    totalRunningHours,
    totalCpuCharges,
    totalRamCharges,
    totalRevenue,
    byTenant,
    calculatedAt: asOf.toISOString(),
  };
}
