'use client';

import { Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Cpu, PlusCircle, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ConfirmationDialog,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  VMCard,
} from '@/components/design-system';
import type { VirtualMachineDTO } from '@/types';

function StudentVmsContent() {
  const searchParams = useSearchParams();
  const [vms, setVms] = useState<VirtualMachineDTO[]>([]);
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'RUNNING' | 'STOPPED' | 'TERMINATED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [terminateTarget, setTerminateTarget] = useState<VirtualMachineDTO | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/vms', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed to load virtual machines.');
      setVms(data.vms);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load VMs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vms.filter((vm) => {
      if (statusFilter !== 'ALL' && vm.status !== statusFilter) return false;
      if (q && !vm.name.toLowerCase().includes(q) && !vm.vmId.toLowerCase().includes(q) && !vm.hostId.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [vms, search, statusFilter]);

  const act = async (vm: VirtualMachineDTO, action: 'start' | 'stop' | 'terminate') => {
    setBusyId(vm.vmId);
    try {
      const res = await fetch(`/api/vms/${vm.vmId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error?.message ?? `Failed to ${action} VM.`);
        return;
      }
      toast.success(
        action === 'start' && data.autoMigrated
          ? `Started "${vm.name}" on ${data.vm.hostId} (auto-migrated from ${data.previousHostId}).`
          : `VM "${vm.name}" ${action === 'start' ? 'started' : action === 'stop' ? 'stopped' : 'terminated'}.`
      );
      setTerminateTarget(null);
      await load();
    } catch {
      toast.error(`Network error while attempting to ${action} VM.`);
    } finally {
      setBusyId(null);
    }
  };

  if (loading && vms.length === 0) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Virtual Machines"
        description="Start, stop, or terminate your isolated virtual machines. Billing pauses immediately when stopped."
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

      {vms.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#ECEAE4] bg-white p-4 shadow-card sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#989386]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your VMs…"
              className="pl-10"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'RUNNING', 'STOPPED', 'TERMINATED'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`rounded-xl px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                  statusFilter === s
                    ? 'bg-[#342E1E] text-white'
                    : 'bg-[#F5F5F2] text-[#5C5546] hover:bg-[#ECEAE4]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState
          icon={Cpu}
          title={vms.length === 0 ? "You haven't created any VMs yet" : 'No VMs match your filter'}
          description={
            vms.length === 0
              ? 'Launch your first virtual machine with Ubuntu, Debian, or Rocky Linux using our guided wizard.'
              : 'Clear your search or status filter to view all your VMs.'
          }
          action={
            vms.length === 0 ? (
              <Button asChild>
                <Link href="/dashboard/create-vm">
                  <PlusCircle className="h-4 w-4" />
                  Launch Your First VM
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((vm) => (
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
      )}

      <ConfirmationDialog
        open={Boolean(terminateTarget)}
        onOpenChange={(open) => !open && setTerminateTarget(null)}
        title={`Terminate "${terminateTarget?.name}"?`}
        description="This permanently stops the VM and releases allocated host resources if running. Event history and billing records are preserved."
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

export default function StudentVmsPage() {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <StudentVmsContent />
    </Suspense>
  );
}
