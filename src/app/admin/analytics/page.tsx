'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { BarChart3, Camera, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ChartCard, EmptyState, LoadingSkeleton, PageHeader } from '@/components/design-system';
import {
  BillingTrendChart,
  UtilisationTimeSeriesChart,
  VmDistributionPie,
  VmPerHostChart,
  type HostChartDatum,
} from '@/components/charts/ClusterCharts';
import { LocalTime } from '@/components/shared/LocalTime';
import { formatLocalShortDate } from '@/lib/formatters';
import type { TenantBillingDTO } from '@/types';

interface MatrixRow {
  hostId: string;
  points: Array<{
    timestamp: string;
    cpuUtilisationPct: number;
    ramUtilisationPct: number;
    runningVmCount: number;
    powerStatus: 'ON' | 'OFF';
  }>;
}

function heatColor(pct: number, powerStatus: 'ON' | 'OFF'): string {
  if (powerStatus === 'OFF') return 'bg-[#EFEFED] text-[#8A8C90]';
  if (pct >= 85) return 'bg-[#AE5641] text-white';
  if (pct >= 65) return 'bg-[#CD9E53] text-white';
  if (pct >= 40) return 'bg-[#6D828B] text-white';
  if (pct >= 15) return 'bg-[#A7B5A0] text-[#283324]';
  return 'bg-[#EFF3ED] text-[#4E6449]';
}

export default function AdminAnalyticsPage() {
  const [matrix, setMatrix] = useState<MatrixRow[]>([]);
  const [hostDistribution, setHostDistribution] = useState<HostChartDatum[]>([]);
  const [vmDistribution, setVmDistribution] = useState<Array<{ name: string; value: number }>>([]);
  const [billingTenants, setBillingTenants] = useState<TenantBillingDTO[]>([]);
  const [metric, setMetric] = useState<'cpu' | 'ram'>('cpu');
  const [loading, setLoading] = useState(true);
  const [capturing, setCapturing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [heatRes, sumRes, billRes] = await Promise.all([
        fetch('/api/analytics/heatmap?limit=16', { cache: 'no-store' }),
        fetch('/api/dashboard/summary', { cache: 'no-store' }),
        fetch('/api/billing/summary', { cache: 'no-store' }),
      ]);
      const heatData = await heatRes.json();
      const sumData = await sumRes.json();
      const billData = await billRes.json();

      if (heatRes.ok && Array.isArray(heatData.matrix)) setMatrix(heatData.matrix);
      if (sumRes.ok) {
        setHostDistribution(sumData.hostDistribution ?? []);
        setVmDistribution(sumData.vmStatusDistribution ?? []);
      }
      if (billRes.ok && Array.isArray(billData.byTenant)) {
        setBillingTenants(billData.byTenant);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const captureNow = async () => {
    setCapturing(true);
    try {
      const res = await fetch('/api/analytics/snapshot', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Snapshot failed.');
      toast.success(`Captured ${data.count} host utilisation snapshots.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Snapshot failed.');
    } finally {
      setCapturing(false);
    }
  };

  // Compute average CPU and RAM over time across hosts using real snapshots
  const { cpuSeries, ramSeries } = useMemo(() => {
    const maxLen = matrix.reduce((m, r) => Math.max(m, r.points.length), 0);
    const cpuArr: Array<{ label: string; value: number }> = [];
    const ramArr: Array<{ label: string; value: number }> = [];

    for (let i = 0; i < maxLen; i++) {
      let cpuSum = 0;
      let ramSum = 0;
      let count = 0;
      let ts = '';
      for (const row of matrix) {
        const pt = row.points[i];
        if (!pt) continue;
        cpuSum += pt.cpuUtilisationPct;
        ramSum += pt.ramUtilisationPct;
        ts = pt.timestamp;
        count += 1;
      }
      if (count > 0) {
        const label = formatLocalShortDate(ts);
        cpuArr.push({ label, value: Math.round((cpuSum / count) * 10) / 10 });
        ramArr.push({ label, value: Math.round((ramSum / count) * 10) / 10 });
      }
    }
    return { cpuSeries: cpuArr, ramSeries: ramArr };
  }, [matrix]);

  // Aggregate real billing interval charges by UTC day
  const billingSeries = useMemo(() => {
    const buckets = new Map<string, { cpu: number; ram: number; total: number }>();
    for (const tenant of billingTenants) {
      for (const interval of tenant.history) {
        const dayKey = interval.startedAt.slice(0, 10);
        const cur = buckets.get(dayKey) ?? { cpu: 0, ram: 0, total: 0 };
        cur.cpu += interval.cpuCharge;
        cur.ram += interval.ramCharge;
        cur.total += interval.totalCharge;
        buckets.set(dayKey, cur);
      }
    }
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, vals]) => ({
        label: day.slice(5),
        cpu: Math.round(vals.cpu * 100) / 100,
        ram: Math.round(vals.ram * 100) / 100,
        total: Math.round(vals.total * 100) / 100,
      }));
  }, [billingTenants]);

  if (loading && matrix.length === 0 && hostDistribution.length === 0) {
    return <LoadingSkeleton />;
  }

  const hasPoints = matrix.some((r) => r.points.length > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cluster Analytics"
        description="Real-time telemetry, utilisation trends, workload distribution, and event-based billing trends."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={captureNow} disabled={capturing}>
              <Camera className="h-3.5 w-3.5" />
              {capturing ? 'Capturing…' : 'Capture Snapshot'}
            </Button>
            <Button size="sm" variant="outline" onClick={load} disabled={loading}>
              <RefreshCw className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Time-Series Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard
          title="CPU Utilisation Over Time"
          description="Average cluster vCPU load across captured snapshots."
        >
          <UtilisationTimeSeriesChart
            data={cpuSeries}
            label="Avg CPU %"
            color="#6D828B"
            softColor="#B8C8CE"
          />
        </ChartCard>

        <ChartCard
          title="RAM Utilisation Over Time"
          description="Average cluster physical RAM load across captured snapshots."
        >
          <UtilisationTimeSeriesChart
            data={ramSeries}
            label="Avg RAM %"
            color="#7E9676"
            softColor="#C4D4BD"
          />
        </ChartCard>
      </div>

      {/* Distribution + Running vs Stopped */}
      <div className="grid gap-5 lg:grid-cols-3">
        <ChartCard
          title="VM Distribution Across Hosts"
          description="Active running workloads per physical compute node."
          className="lg:col-span-1"
        >
          <VmPerHostChart data={hostDistribution} />
        </ChartCard>

        <ChartCard
          title="Running vs Stopped VMs"
          description="Lifecycle breakdown across all tenant accounts."
          className="lg:col-span-1"
        >
          <VmDistributionPie data={vmDistribution} />
        </ChartCard>

        <ChartCard
          title="Billing Trends (INR)"
          description="Daily revenue breakdown from persistent billing intervals."
          className="lg:col-span-1"
        >
          <BillingTrendChart data={billingSeries} />
        </ChartCard>
      </div>

      {/* Host Utilisation Heatmap */}
      {!hasPoints ? (
        <EmptyState
          icon={BarChart3}
          title="No utilisation snapshots recorded yet"
          description="Snapshots capture automatically on every VM lifecycle event. Capture a baseline snapshot to initialize the heatmap."
          action={
            <Button onClick={captureNow} disabled={capturing}>
              <Camera className="h-4 w-4" />
              Capture Baseline Snapshot
            </Button>
          }
        />
      ) : (
        <ChartCard
          title="Host Utilisation Heatmap"
          description="Chronological load intensity across all four physical nodes (oldest → newest)."
          action={
            <div className="inline-flex rounded-xl bg-[#F5F5F2] p-1">
              <button
                onClick={() => setMetric('cpu')}
                className={`rounded-lg px-3 py-1 text-[11.5px] font-medium transition-colors ${
                  metric === 'cpu' ? 'bg-white text-[#342E1E] shadow-pill' : 'text-[#6B6454]'
                }`}
              >
                CPU %
              </button>
              <button
                onClick={() => setMetric('ram')}
                className={`rounded-lg px-3 py-1 text-[11.5px] font-medium transition-colors ${
                  metric === 'ram' ? 'bg-white text-[#342E1E] shadow-pill' : 'text-[#6B6454]'
                }`}
              >
                RAM %
              </button>
            </div>
          }
        >
          <div className="space-y-3 overflow-x-auto pb-1">
            {matrix.map((row) => (
              <div key={row.hostId} className="flex items-center gap-3 min-w-max">
                <span className="w-20 shrink-0 text-[12.5px] font-semibold text-[#342E1E]">
                  {row.hostId}
                </span>
                <div className="flex items-center gap-1.5">
                  {row.points.map((pt, idx) => {
                    const value = metric === 'cpu' ? pt.cpuUtilisationPct : pt.ramUtilisationPct;
                    return (
                      <div
                        key={`${pt.timestamp}-${idx}`}
                        title={`${row.hostId} | ${value}% | ${pt.runningVmCount} VMs | ${pt.powerStatus}`}
                        className={`flex h-11 w-12 items-center justify-center rounded-xl text-[11px] font-semibold tabular-nums transition-transform hover:scale-105 ${heatColor(value, pt.powerStatus)}`}
                      >
                        {pt.powerStatus === 'OFF' ? 'OFF' : `${Math.round(value)}%`}
                      </div>
                    );
                  })}
                </div>
                {row.points.length > 0 ? (
                  <span className="ml-2 text-[11px] text-[#7C7667] whitespace-nowrap">
                    Latest: <LocalTime value={row.points[row.points.length - 1].timestamp} short />
                  </span>
                ) : null}
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-3 border-t border-[#F0EEE8] pt-4 text-[11.5px] text-[#6B6454]">
              <span className="font-semibold text-[#342E1E]">Intensity:</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#EFF3ED]" /> 0–14%</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#A7B5A0]" /> 15–39%</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#6D828B]" /> 40–64%</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#CD9E53]" /> 65–84%</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#AE5641]" /> 85%+</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#EFEFED]" /> Off</span>
            </div>
          </div>
        </ChartCard>
      )}
    </div>
  );
}
