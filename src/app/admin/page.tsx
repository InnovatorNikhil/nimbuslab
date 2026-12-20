'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Cpu,
  HardDrive,
  Play,
  ReceiptIndianRupee,
  RefreshCw,
  Server,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  ChartCard,
  HostCard,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
} from '@/components/design-system';
import { HostResourceChart, VmDistributionPie } from '@/components/charts/ClusterCharts';
import { EventLogTable } from '@/components/events/EventLogTable';
import { formatCurrency } from '@/lib/formatters';
import type { EventDTO, HostDTO } from '@/types';

interface AdminSummaryPayload {
  kpis: {
    totalHosts: number;
    activeHosts: number;
    poweredOffHosts: number;
    runningVms: number;
    stoppedVms: number;
    terminatedVms: number;
    totalTenants: number;
    cpuUtilisationPct: number;
    ramUtilisationPct: number;
    usedVirtualCpu: number;
    totalVirtualCpu: number;
    usedRamGb: number;
    totalRamGb: number;
    totalRevenue: number;
    totalCpuCharges: number;
    totalRamCharges: number;
    activePlacementPolicy: 'BEST_FIT' | 'FIRST_FIT';
  };
  hostDistribution: Array<{
    hostId: string;
    name: string;
    powerStatus: 'ON' | 'OFF';
    allocatedCpu: number;
    availableCpu: number;
    cpuCapacity: number;
    allocatedRam: number;
    availableRam: number;
    ramCapacity: number;
    cpuUtilisationPct: number;
    ramUtilisationPct: number;
    runningVms: number;
  }>;
  vmStatusDistribution: Array<{ name: string; value: number }>;
  recentEvents: EventDTO[];
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminSummaryPayload | null>(null);
  const [hosts, setHosts] = useState<HostDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, hostRes] = await Promise.all([
        fetch('/api/dashboard/summary', { cache: 'no-store' }),
        fetch('/api/hosts', { cache: 'no-store' }),
      ]);
      const sumJson = await sumRes.json();
      const hostJson = await hostRes.json();
      if (!sumRes.ok) throw new Error(sumJson?.error?.message ?? 'Failed to load dashboard.');
      setData(sumJson);
      if (hostRes.ok && Array.isArray(hostJson.hosts)) {
        setHosts(hostJson.hosts);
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

  if (loading && !data) return <LoadingSkeleton />;
  if (!data) return null;

  const { kpis, hostDistribution, vmStatusDistribution, recentEvents } = data;

  return (
    <div className="space-y-7">
      <PageHeader
        title="Overview"
        description="Real-time pulse of your NimbusLab physical cluster, virtual machines, tenants, and billing."
        actions={
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center rounded-full border border-[#E7E5DF] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#5C5546]">
              Policy: <strong className="ml-1 text-[#342E1E]">{kpis.activePlacementPolicy}</strong>
            </span>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* 6 Soft Pastel Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Total Hosts"
          value={kpis.totalHosts}
          subtitle={`${kpis.activeHosts} active · ${kpis.poweredOffHosts} powered off`}
          icon={Server}
          tone="slate"
          trend={kpis.activeHosts === kpis.totalHosts ? 'All online' : `${kpis.activeHosts} active`}
        />
        <MetricCard
          label="Running Virtual Machines"
          value={kpis.runningVms}
          subtitle={`${kpis.stoppedVms} stopped · ${kpis.terminatedVms} terminated`}
          icon={Play}
          tone="sage"
          trend="Live workloads"
        />
        <MetricCard
          label="Total Tenants"
          value={kpis.totalTenants}
          subtitle="Isolated student workspaces"
          icon={Users}
          tone="beige"
          trend="RBAC isolated"
        />
        <MetricCard
          label="Overall CPU Utilisation"
          value={`${kpis.cpuUtilisationPct.toFixed(1)}%`}
          subtitle={`${kpis.usedVirtualCpu} / ${kpis.totalVirtualCpu} vCPU allocated`}
          icon={Cpu}
          tone="olive"
          trend="1.5× overcommit"
        />
        <MetricCard
          label="RAM Utilisation"
          value={`${kpis.ramUtilisationPct.toFixed(1)}%`}
          subtitle={`${kpis.usedRamGb} / ${kpis.totalRamGb} GB allocated`}
          icon={HardDrive}
          tone="terracotta"
          trend="No overcommit"
        />
        <MetricCard
          label="Estimated Revenue"
          value={formatCurrency(kpis.totalRevenue)}
          subtitle={`CPU ${formatCurrency(kpis.totalCpuCharges)} · RAM ${formatCurrency(kpis.totalRamCharges)}`}
          icon={ReceiptIndianRupee}
          tone="mustard"
          trend="Event-sourced"
        />
      </div>

      {/* Infrastructure Host Overview (4 Host Cards) */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[19px] font-semibold tracking-tight text-[#342E1E]">
              Infrastructure Overview
            </h2>
            <p className="text-[12.5px] text-[#6B6454]">
              Live capacity across all four physical compute nodes.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/hosts">
              Manage hosts
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {hosts.map((host) => (
            <HostCard
              key={host.hostId}
              host={host}
              action={
                <Button asChild size="sm" variant="outline">
                  <Link href={`/admin/hosts?host=${host.hostId}`}>Details</Link>
                </Button>
              }
            />
          ))}
        </div>
      </section>

      {/* Analytics Row */}
      <div className="grid gap-5 lg:grid-cols-3">
        <ChartCard
          title="Host Resource Allocation"
          description="Used vs available virtual CPU and physical RAM per host."
          className="lg:col-span-2"
        >
          <HostResourceChart data={hostDistribution} />
        </ChartCard>

        <ChartCard
          title="VM Lifecycle Mix"
          description="Running, stopped, and terminated instances."
        >
          <VmDistributionPie data={vmStatusDistribution} />
        </ChartCard>
      </div>

      {/* Recent Activity */}
      <EventLogTable events={recentEvents} title="Recent Cluster Activity" compact />
    </div>
  );
}
