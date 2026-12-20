'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Cpu,
  HardDrive,
  Play,
  PlusCircle,
  ReceiptIndianRupee,
  RefreshCw,
  Square,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  ConfirmationDialog,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  VMCard,
} from '@/components/design-system';
import { EventLogTable } from '@/components/events/EventLogTable';
import { formatCurrency, formatHours } from '@/lib/formatters';
import type { EventDTO, VirtualMachineDTO } from '@/types';

interface TenantSummaryPayload {
  kpis: {
    totalVms: number;
    runningVms: number;
    stoppedVms: number;
    terminatedVms: number;
    currentBill: number;
    cpuCharge: number;
    ramCharge: number;
    runningHours: number;
    allocatedCpu: number;
    allocatedRam: number;
    activePlacementPolicy: 'BEST_FIT' | 'FIRST_FIT';
  };
  recentEvents: EventDTO[];
}

export default function StudentOverviewPage() {
  const [data, setData] = useState<TenantSummaryPayload | null>(null);
  const [vms, setVms] = useState<VirtualMachineDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [terminateTarget, setTerminateTarget] = useState<VirtualMachineDTO | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, vmRes] = await Promise.all([
        fetch('/api/dashboard/summary', { cache: 'no-store' }),
        fetch('/api/vms', { cache: 'no-store' }),
      ]);
      const sumJson = await sumRes.json();
      const vmJson = await vmRes.json();
      if (!sumRes.ok) throw new Error(sumJson?.error?.message ?? 'Failed to load dashboard.');
      setData(sumJson);
      if (vmRes.ok && Array.isArray(vmJson.vms)) {
        setVms(vmJson.vms.slice(0, 3));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (vm: VirtualMachineDTO, action: 'start' | 'stop' | 'terminate') => {
    setBusyId(vm.vmId);
    try {
      const res = await fetch(`/api/vms/${vm.vmId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const resData = await res.json();
      if (!res.ok) {
        toast.error(resData?.error?.message ?? `Failed to ${action} VM.`);
        return;
      }
      toast.success(`VM "${vm.name}" ${action === 'start' ? 'started' : action === 'stop' ? 'stopped' : 'terminated'}.`);
      setTerminateTarget(null);
      await load();
    } catch {
      toast.error('Network error while updating VM.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) return <LoadingSkeleton />;
  if (!data) return null;

  const { kpis, recentEvents } = data;

  return (
    <div className="space-y-7">
      <PageHeader
        title="Welcome to your workspace"
        description="Launch isolated virtual machines, monitor live resource usage, and track transparent INR billing."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
              Refresh
            </Button>
            <Button asChild size="sm">
              <Link href="/dashboard/create-vm">
                <PlusCircle className="h-4 w-4" />
                Create VM
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          label="Total VMs"
          value={kpis.totalVms}
          subtitle={`${kpis.terminatedVms} terminated (history kept)`}
          icon={Cpu}
          tone="slate"
        />
        <MetricCard
          label="Running VMs"
          value={kpis.runningVms}
          subtitle="Active metered workloads"
          icon={Play}
          tone="sage"
          trend="Billing active"
        />
        <MetricCard
          label="Stopped VMs"
          value={kpis.stoppedVms}
          subtitle="Paused — zero billing"
          icon={Square}
          tone="beige"
        />
        <MetricCard
          label="Current Bill"
          value={formatCurrency(kpis.currentBill)}
          subtitle={`${formatHours(kpis.runningHours)} total running time`}
          icon={ReceiptIndianRupee}
          tone="mustard"
        />
        <MetricCard
          label="CPU Allocation"
          value={`${kpis.allocatedCpu} vCPU`}
          subtitle={`CPU charge: ${formatCurrency(kpis.cpuCharge)}`}
          icon={Cpu}
          tone="olive"
        />
        <MetricCard
          label="RAM Allocation"
          value={`${kpis.allocatedRam} GB`}
          subtitle={`RAM charge: ${formatCurrency(kpis.ramCharge)}`}
          icon={HardDrive}
          tone="terracotta"
        />
      </div>

      {vms.length > 0 ? (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[19px] font-semibold text-[#342E1E]">Your Recent VMs</h2>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/vms">View all</Link>
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {vms.map((vm) => (
              <VMCard
                key={vm.vmId}
                vm={vm}
                busy={busyId === vm.vmId}
                onStart={() => act(vm, 'start')}
                onStop={() => act(vm, 'stop')}
                onTerminate={() => setTerminateTarget(vm)}
              />
            ))}
          </div>
        </section>
      ) : null}

      <EventLogTable events={recentEvents} title="Recent VM Activity" compact />

      <ConfirmationDialog
        open={Boolean(terminateTarget)}
        onOpenChange={(open) => !open && setTerminateTarget(null)}
        title={`Terminate "${terminateTarget?.name}"?`}
        description="Termination stops this VM permanently and releases host resources. Billing and activity history are preserved."
        confirmLabel="Terminate VM"
        destructive
        loading={Boolean(terminateTarget && busyId === terminateTarget.vmId)}
        onConfirm={() => {
          if (terminateTarget) return act(terminateTarget, 'terminate');
        }}
      />
    </div>
  );
}
