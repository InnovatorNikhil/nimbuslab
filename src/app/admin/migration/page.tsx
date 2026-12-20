'use client';

import { Suspense, useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeftRight, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { PageHeader, EmptyState } from '@/components/shared/EmptyState';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';
import { UtilisationBar } from '@/components/hosts/UtilisationBar';
import type { HostDTO, VirtualMachineDTO } from '@/types';

function AdminMigrationContent() {
  const searchParams = useSearchParams();
  const preselectVmId = searchParams.get('vmId') ?? '';
  const [vms, setVms] = useState<VirtualMachineDTO[]>([]);
  const [hosts, setHosts] = useState<HostDTO[]>([]);
  const [selectedVmId, setSelectedVmId] = useState(preselectVmId);
  const [destHostId, setDestHostId] = useState('');
  const [loading, setLoading] = useState(true);
  const [migrating, setMigrating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [vmRes, hostRes] = await Promise.all([
        fetch('/api/vms?status=RUNNING', { cache: 'no-store' }),
        fetch('/api/hosts', { cache: 'no-store' }),
      ]);
      const vmData = await vmRes.json();
      const hostData = await hostRes.json();
      if (!vmRes.ok) throw new Error(vmData?.error?.message ?? 'Failed to load VMs.');
      if (!hostRes.ok) throw new Error(hostData?.error?.message ?? 'Failed to load hosts.');
      setVms(vmData.vms);
      setHosts(hostData.hosts);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load migration console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selectedVm = vms.find((v) => v.vmId === selectedVmId) ?? null;
  const destHost = hosts.find((h) => h.hostId === destHostId) ?? null;

  const validationError = (() => {
    if (!selectedVm || !destHost) return null;
    if (selectedVm.hostId === destHost.hostId) return 'Cannot migrate VM to its current host.';
    if (destHost.powerStatus !== 'ON') return `Destination host ${destHost.hostId} is powered OFF.`;
    if (destHost.availableCpu < selectedVm.cpu) {
      return `Insufficient vCPU: ${destHost.hostId} has ${destHost.availableCpu} free (needs ${selectedVm.cpu}).`;
    }
    if (destHost.availableRam < selectedVm.ram) {
      return `Insufficient RAM: ${destHost.hostId} has ${destHost.availableRam} GB free (needs ${selectedVm.ram} GB).`;
    }
    return null;
  })();

  const handleMigrate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVm || !destHostId) return;
    setMigrating(true);
    try {
      const res = await fetch(`/api/vms/${selectedVm.vmId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'migrate', destinationHostId: destHostId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Migration failed.');
      toast.success(
        `Live migrated "${selectedVm.name}" from ${data.sourceHostId} to ${data.destinationHostId}.`
      );
      setSelectedVmId('');
      setDestHostId('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Migration failed.');
    } finally {
      setMigrating(false);
    }
  };

  if (loading && hosts.length === 0) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Migration Console"
        description="Atomically move running VMs between physical hosts with ACID rollback safety and capacity checks."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            Refresh
          </Button>
        }
      />

      {vms.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No running VMs available to migrate"
          description="Only RUNNING virtual machines can be live migrated across physical hosts."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Configure Migration</CardTitle>
              <CardDescription>
                Backend validates capacity inside a MongoDB transaction to prevent partial allocation.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleMigrate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="vm-select">Running Virtual Machine</Label>
                  <select
                    id="vm-select"
                    value={selectedVmId}
                    onChange={(e) => setSelectedVmId(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    required
                  >
                    <option value="">Select a running VM…</option>
                    {vms.map((vm) => (
                      <option key={vm.vmId} value={vm.vmId}>
                        {vm.name} ({vm.cpu} vCPU, {vm.ram} GB) — on {vm.hostId}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="dest-select">Destination Host</Label>
                  <select
                    id="dest-select"
                    value={destHostId}
                    onChange={(e) => setDestHostId(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    required
                  >
                    <option value="">Select destination host…</option>
                    {hosts.map((h) => (
                      <option key={h.hostId} value={h.hostId}>
                        {h.hostId} ({h.powerStatus}) — {h.availableCpu} vCPU, {h.availableRam} GB free
                      </option>
                    ))}
                  </select>
                </div>

                {selectedVm && destHost ? (
                  <div
                    className={
                      validationError
                        ? 'flex items-start gap-2 rounded-xl border border-[#EBD8D1] bg-[#F8ECE8] p-3.5 text-[12.5px] text-[#AE5641]'
                        : 'flex items-start gap-2 rounded-xl border border-[#DCE4D9] bg-[#EFF3ED] p-3.5 text-[12.5px] text-[#4B6B43]'
                    }
                  >
                    {validationError ? (
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    )}
                    <span>
                      {validationError
                        ? validationError
                        : `Ready: Move ${selectedVm.name} from ${selectedVm.hostId} → ${destHost.hostId}. Destination will retain ${destHost.availableCpu - selectedVm.cpu} vCPU and ${destHost.availableRam - selectedVm.ram} GB RAM free.`}
                    </span>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  className="w-full"
                  disabled={!selectedVm || !destHost || Boolean(validationError) || migrating}
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  {migrating ? 'Migrating…' : 'Execute Live Migration'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Cluster Host Capacity</CardTitle>
              <CardDescription>Current available CPU and RAM headroom per physical node.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {hosts.map((h) => (
                <div
                  key={h.hostId}
                  className="rounded-xl border border-[#ECEAE4] bg-[#F8F8F5] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-semibold">{h.hostId}</span>
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {h.powerStatus}
                    </span>
                  </div>
                  <UtilisationBar
                    label="vCPU"
                    used={h.allocatedCpu}
                    total={h.virtualCpuCapacity}
                    unit="vCPU"
                    pct={h.cpuUtilisationPct}
                  />
                  <UtilisationBar
                    label="RAM"
                    used={h.allocatedRam}
                    total={h.physicalRamGb}
                    unit="GB"
                    pct={h.ramUtilisationPct}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function AdminMigrationPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminMigrationContent />
    </Suspense>
  );
}
