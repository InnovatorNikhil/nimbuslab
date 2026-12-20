'use client';

import { Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Cpu,
  MoreHorizontal,
  Play,
  RefreshCw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  StatusBadge,
} from '@/components/design-system';
import { LocalTime } from '@/components/shared/LocalTime';
import type { VirtualMachineDTO } from '@/types';

function AdminVmsContent() {
  const searchParams = useSearchParams();
  const [vms, setVms] = useState<VirtualMachineDTO[]>([]);
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'RUNNING' | 'STOPPED' | 'TERMINATED'>('ALL');
  const [hostFilter, setHostFilter] = useState('ALL');
  const [osFilter, setOsFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [terminateTarget, setTerminateTarget] = useState<VirtualMachineDTO | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/vms', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed to load VMs.');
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

  const hosts = useMemo(() => Array.from(new Set(vms.map((v) => v.hostId))).sort(), [vms]);
  const osList = useMemo(() => Array.from(new Set(vms.map((v) => v.osImageName))).sort(), [vms]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vms.filter((vm) => {
      if (statusFilter !== 'ALL' && vm.status !== statusFilter) return false;
      if (hostFilter !== 'ALL' && vm.hostId !== hostFilter) return false;
      if (osFilter !== 'ALL' && vm.osImageName !== osFilter) return false;
      if (
        q &&
        !vm.name.toLowerCase().includes(q) &&
        !vm.vmId.toLowerCase().includes(q) &&
        !(vm.tenantEmail ?? '').toLowerCase().includes(q) &&
        !(vm.tenantName ?? '').toLowerCase().includes(q) &&
        !vm.hostId.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [vms, search, statusFilter, hostFilter, osFilter]);

  const runAction = async (vm: VirtualMachineDTO, action: 'start' | 'stop' | 'terminate') => {
    setBusyId(vm.vmId);
    try {
      const res = await fetch(`/api/vms/${vm.vmId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? `Failed to ${action} VM.`);
      toast.success(
        action === 'start' && data.autoMigrated
          ? `VM "${vm.name}" restarted on ${data.vm.hostId} (auto-migrated from ${data.previousHostId}).`
          : `VM "${vm.name}" ${action === 'start' ? 'started' : action === 'stop' ? 'stopped' : 'terminated'}.`
      );
      setTerminateTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to ${action} VM.`);
    } finally {
      setBusyId(null);
    }
  };

  if (loading && vms.length === 0) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Virtual Machines"
        description="Search, filter, and control all tenant virtual machines across the cluster."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Refresh
          </Button>
        }
      />

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#ECEAE4] bg-white p-4 shadow-card lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#989386]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by VM name, ID, tenant, or host…"
            className="pl-10"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-10 rounded-xl border border-[#E4E1DA] bg-white px-3 text-[12.5px] text-[#342E1E]"
          >
            <option value="ALL">All Statuses</option>
            <option value="RUNNING">RUNNING</option>
            <option value="STOPPED">STOPPED</option>
            <option value="TERMINATED">TERMINATED</option>
          </select>
          <select
            value={hostFilter}
            onChange={(e) => setHostFilter(e.target.value)}
            className="h-10 rounded-xl border border-[#E4E1DA] bg-white px-3 text-[12.5px] text-[#342E1E]"
          >
            <option value="ALL">All Hosts</option>
            {hosts.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
          <select
            value={osFilter}
            onChange={(e) => setOsFilter(e.target.value)}
            className="h-10 rounded-xl border border-[#E4E1DA] bg-white px-3 text-[12.5px] text-[#342E1E]"
          >
            <option value="ALL">All OS Images</option>
            {osList.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Cpu}
          title="No virtual machines match your filters"
          description="Try clearing your search or filters to view all provisioned VMs."
        />
      ) : (
        <DataTable>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Virtual Machine</TableHead>
                <TableHead>Tenant</TableHead>
                <TableHead>Host</TableHead>
                <TableHead>Resources</TableHead>
                <TableHead>OS Image</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((vm) => (
                <TableRow key={vm.vmId}>
                  <TableCell>
                    <p className="font-semibold text-[13px] text-[#342E1E]">{vm.name}</p>
                    <p className="text-[11px] text-[#7C7667]">{vm.vmId}</p>
                  </TableCell>
                  <TableCell>
                    <p className="text-[12.5px] font-medium text-[#342E1E]">{vm.tenantName ?? '—'}</p>
                    <p className="text-[11px] text-[#7C7667]">{vm.tenantEmail ?? ''}</p>
                  </TableCell>
                  <TableCell className="text-[12.5px] font-medium text-[#4E646E]">
                    {vm.hostId}
                  </TableCell>
                  <TableCell className="text-[12.5px] tabular-nums text-[#342E1E]">
                    {vm.cpu} vCPU · {vm.ram} GB
                  </TableCell>
                  <TableCell className="text-[12.5px] text-[#5C5546]">{vm.osImageName}</TableCell>
                  <TableCell>
                    <StatusBadge status={vm.status} />
                  </TableCell>
                  <TableCell className="text-[12px] text-[#7C7667] whitespace-nowrap">
                    <LocalTime value={vm.createdAt} short />
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busyId === vm.vmId}
                          aria-label="VM actions"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {vm.status === 'STOPPED' ? (
                          <DropdownMenuItem onClick={() => runAction(vm, 'start')}>
                            <Play className="h-3.5 w-3.5 text-[#5F7B56]" />
                            Start VM
                          </DropdownMenuItem>
                        ) : null}
                        {vm.status === 'RUNNING' ? (
                          <>
                            <DropdownMenuItem onClick={() => runAction(vm, 'stop')}>
                              <Square className="h-3.5 w-3.5 text-[#9A6F26]" />
                              Stop VM
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <Link href={`/admin/migration?vmId=${encodeURIComponent(vm.vmId)}`}>
                                <ArrowLeftRight className="h-3.5 w-3.5 text-[#6D828B]" />
                                Live Migrate
                              </Link>
                            </DropdownMenuItem>
                          </>
                        ) : null}
                        {vm.status !== 'TERMINATED' ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => setTerminateTarget(vm)}
                              className="text-[#AE5641] focus:bg-[#F8ECE8] focus:text-[#AE5641]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Terminate VM
                            </DropdownMenuItem>
                          </>
                        ) : (
                          <DropdownMenuItem disabled>History preserved</DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataTable>
      )}

      <ConfirmationDialog
        open={Boolean(terminateTarget)}
        onOpenChange={(open) => !open && setTerminateTarget(null)}
        title={`Terminate "${terminateTarget?.name}"?`}
        description="Termination permanently stops this VM and releases host resources if running. Billing and event history remain preserved."
        confirmLabel="Terminate VM"
        destructive
        loading={Boolean(terminateTarget && busyId === terminateTarget.vmId)}
        onConfirm={() => {
          if (terminateTarget) return runAction(terminateTarget, 'terminate');
        }}
      />
    </div>
  );
}

export default function AdminVmsPage() {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <AdminVmsContent />
    </Suspense>
  );
}
