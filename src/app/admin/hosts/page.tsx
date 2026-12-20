'use client';

import { Suspense, useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Cpu, HardDrive, Power, RefreshCw, Server, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  ConfirmationDialog,
  HostCard,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  ResourceProgress,
  StatusBadge,
} from '@/components/design-system';
import { LocalTime } from '@/components/shared/LocalTime';
import type { HostDTO, HostSummaryDTO, VirtualMachineDTO } from '@/types';

function AdminHostsContent() {
  const searchParams = useSearchParams();
  const initialHostId = searchParams.get('host');
  const [hosts, setHosts] = useState<HostDTO[]>([]);
  const [summary, setSummary] = useState<HostSummaryDTO | null>(null);
  const [vms, setVms] = useState<VirtualMachineDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailHost, setDetailHost] = useState<HostDTO | null>(null);
  const [powerTarget, setPowerTarget] = useState<{ host: HostDTO; nextStatus: 'ON' | 'OFF' } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [hRes, vRes] = await Promise.all([
        fetch('/api/hosts', { cache: 'no-store' }),
        fetch('/api/vms', { cache: 'no-store' }),
      ]);
      const hData = await hRes.json();
      const vData = await vRes.json();
      if (!hRes.ok) throw new Error(hData?.error?.message ?? 'Failed to load hosts.');
      setHosts(hData.hosts);
      setSummary(hData.summary);
      if (vRes.ok && Array.isArray(vData.vms)) setVms(vData.vms);
      setDetailHost((prev) => {
        if (prev) return hData.hosts.find((h: HostDTO) => h.hostId === prev.hostId) ?? null;
        if (initialHostId) return hData.hosts.find((h: HostDTO) => h.hostId === initialHostId) ?? null;
        return null;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load hosts.');
    } finally {
      setLoading(false);
    }
  }, [initialHostId]);

  useEffect(() => {
    load();
  }, [load]);

  const confirmPowerToggle = async () => {
    if (!powerTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/hosts/${powerTarget.host.hostId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ powerStatus: powerTarget.nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Power action failed.');
      toast.success(`Host ${powerTarget.host.hostId} powered ${powerTarget.nextStatus}.`);
      setPowerTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Power action failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !summary) return <LoadingSkeleton />;

  const hostAssignedVms = detailHost
    ? vms.filter((v) => v.hostId === detailHost.hostId && v.status !== 'TERMINATED')
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Host Management"
        description="Inspect physical CPU, virtual overcommit headroom, RAM allocation, and power state for every compute node."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Refresh
          </Button>
        }
      />

      {summary ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Physical Hosts"
            value={summary.totalHosts}
            subtitle={`${summary.activeHosts} active · ${summary.poweredOffHosts} off`}
            icon={Server}
            tone="slate"
          />
          <MetricCard
            label="Virtual CPU Capacity"
            value={`${summary.totalVirtualCpu} vCPU`}
            subtitle={`${summary.totalPhysicalCpu} pCPU × 1.5 ratio`}
            icon={Cpu}
            tone="olive"
          />
          <MetricCard
            label="vCPU Used / Free"
            value={`${summary.usedVirtualCpu} / ${summary.availableVirtualCpu}`}
            subtitle={`${summary.cpuUtilisationPct.toFixed(1)}% cluster load`}
            icon={Cpu}
            tone="beige"
          />
          <MetricCard
            label="Total RAM Pool"
            value={`${summary.totalRamGb} GB`}
            subtitle={`${summary.usedRamGb} GB used · ${summary.availableRamGb} GB free`}
            icon={HardDrive}
            tone="sage"
          />
        </div>
      ) : null}

      <div className="grid gap-5 md:grid-cols-2">
        {hosts.map((host) => (
          <HostCard
            key={host.hostId}
            host={host}
            onViewDetails={(h) => setDetailHost(h)}
            action={
              <Button
                size="sm"
                variant={host.powerStatus === 'ON' ? 'ghost' : 'slate'}
                onClick={() =>
                  setPowerTarget({
                    host,
                    nextStatus: host.powerStatus === 'ON' ? 'OFF' : 'ON',
                  })
                }
              >
                <Power className="h-3.5 w-3.5" />
                {host.powerStatus === 'ON' ? 'Power Off' : 'Power On'}
              </Button>
            }
          />
        ))}
      </div>

      {/* Host Detail Side Drawer */}
      {detailHost ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#342E1E]/25 backdrop-blur-[1px]"
            onClick={() => setDetailHost(null)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E7E5DF] bg-white shadow-elevated">
            <div className="flex items-start justify-between border-b border-[#ECEAE4] px-6 py-5">
              <div>
                <h2 className="text-[18px] font-semibold text-[#342E1E]">{detailHost.name}</h2>
                <p className="mt-0.5 text-[12px] text-[#7C7667]">{detailHost.hostId}</p>
              </div>
              <button
                onClick={() => setDetailHost(null)}
                className="rounded-lg p-1.5 text-[#6B6454] hover:bg-[#F5F5F2]"
                aria-label="Close host details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="flex items-center justify-between">
                <StatusBadge status={detailHost.powerStatus} />
                <span className="text-[11.5px] text-[#7C7667]">
                  Provisioned <LocalTime value={detailHost.createdAt} short />
                </span>
              </div>

              <div className="space-y-4 rounded-2xl bg-[#F8F8F5] p-4">
                <ResourceProgress
                  label="Virtual CPU"
                  used={detailHost.allocatedCpu}
                  total={detailHost.virtualCpuCapacity}
                  unit="vCPU"
                  pct={detailHost.cpuUtilisationPct}
                  variant="cpu"
                />
                <ResourceProgress
                  label="Physical RAM"
                  used={detailHost.allocatedRam}
                  total={detailHost.physicalRamGb}
                  unit="GB"
                  pct={detailHost.ramUtilisationPct}
                  variant="ram"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-[12.5px]">
                {[
                  ['Physical CPU', `${detailHost.physicalCpuCores} cores`],
                  ['Overcommit Ratio', `${detailHost.cpuOvercommitRatio}×`],
                  ['Allocated vCPU', `${detailHost.allocatedCpu} vCPU`],
                  ['Available vCPU', `${detailHost.availableCpu} vCPU`],
                  ['Allocated RAM', `${detailHost.allocatedRam} GB`],
                  ['Available RAM', `${detailHost.availableRam} GB`],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-xl border border-[#ECEAE4] p-3">
                    <p className="text-[11px] text-[#7C7667]">{label}</p>
                    <p className="mt-0.5 font-semibold text-[#342E1E] tabular-nums">{val}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-[13.5px] font-semibold text-[#342E1E]">
                  Assigned VMs ({hostAssignedVms.length})
                </h3>
                {hostAssignedVms.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#E2DFD8] py-6 text-center text-[12.5px] text-[#7C7667]">
                    No active or stopped VMs assigned to this host.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {hostAssignedVms.map((vm) => (
                      <div
                        key={vm.vmId}
                        className="flex items-center justify-between rounded-xl border border-[#ECEAE4] bg-[#FCFCFA] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#342E1E]">
                            {vm.name}
                          </p>
                          <p className="text-[11px] text-[#7C7667] tabular-nums">
                            {vm.cpu} vCPU · {vm.ram} GB · {vm.osImageName}
                          </p>
                        </div>
                        <StatusBadge status={vm.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-[#ECEAE4] p-4">
              <Button
                className="w-full"
                variant={detailHost.powerStatus === 'ON' ? 'destructive' : 'slate'}
                onClick={() =>
                  setPowerTarget({
                    host: detailHost,
                    nextStatus: detailHost.powerStatus === 'ON' ? 'OFF' : 'ON',
                  })
                }
              >
                <Power className="h-4 w-4" />
                Power {detailHost.powerStatus === 'ON' ? 'OFF' : 'ON'} {detailHost.hostId}
              </Button>
            </div>
          </aside>
        </div>
      ) : null}

      <ConfirmationDialog
        open={Boolean(powerTarget)}
        onOpenChange={(open) => !open && setPowerTarget(null)}
        title={
          powerTarget?.nextStatus === 'OFF'
            ? `Power off ${powerTarget.host.hostId}?`
            : `Power on ${powerTarget?.host.hostId}?`
        }
        description={
          powerTarget?.nextStatus === 'OFF'
            ? 'Hosts with running VMs cannot be powered off until workloads are migrated or stopped.'
            : 'This host will immediately rejoin the active placement pool.'
        }
        confirmLabel={powerTarget?.nextStatus === 'OFF' ? 'Power OFF' : 'Power ON'}
        destructive={powerTarget?.nextStatus === 'OFF'}
        loading={submitting}
        onConfirm={confirmPowerToggle}
      />
    </div>
  );
}

export default function AdminHostsPage() {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <AdminHostsContent />
    </Suspense>
  );
}
