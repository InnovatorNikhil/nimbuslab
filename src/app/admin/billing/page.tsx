'use client';

import { useEffect, useState, useCallback } from 'react';
import { Clock, Cpu, HardDrive, ReceiptIndianRupee, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StatCard } from '@/components/shared/StatCard';
import { PageHeader } from '@/components/shared/EmptyState';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';
import { formatCurrency, formatHours } from '@/lib/formatters';
import type { TenantBillingDTO } from '@/types';

interface PlatformBillingPayload {
  currencySymbol: string;
  cpuRate: number;
  ramRate: number;
  totalRunningHours: number;
  totalCpuCharges: number;
  totalRamCharges: number;
  totalRevenue: number;
  byTenant: TenantBillingDTO[];
}

export default function AdminBillingPage() {
  const [data, setData] = useState<PlatformBillingPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/billing/summary', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to load billing summary.');
      setData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load billing.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <DashboardSkeleton />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Metering & Billing"
        description={`Event-sourced INR billing calculated strictly over RUNNING intervals (₹${data.cpuRate}/vCPU-hr · ₹${data.ramRate}/GB-hr).`}
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            Recalculate
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Revenue"
          value={formatCurrency(data.totalRevenue)}
          subtitle="Reproducible from event log"
          icon={ReceiptIndianRupee}
          accent="emerald"
        />
        <StatCard
          title="Total CPU Charges"
          value={formatCurrency(data.totalCpuCharges)}
          subtitle={`₹${data.cpuRate} per vCPU-hour`}
          icon={Cpu}
          accent="blue"
        />
        <StatCard
          title="Total RAM Charges"
          value={formatCurrency(data.totalRamCharges)}
          subtitle={`₹${data.ramRate} per GB-hour`}
          icon={HardDrive}
          accent="indigo"
        />
        <StatCard
          title="Total Running Time"
          value={formatHours(data.totalRunningHours)}
          subtitle="Stopped periods excluded"
          icon={Clock}
          accent="slate"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Revenue by Tenant</CardTitle>
          <CardDescription>Live breakdown including open running intervals and closed history.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {data.byTenant.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No billable activity recorded yet.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>VMs</TableHead>
                  <TableHead>Running Time</TableHead>
                  <TableHead>CPU Charge</TableHead>
                  <TableHead>RAM Charge</TableHead>
                  <TableHead className="text-right">Total Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.byTenant.map((t) => (
                  <TableRow key={t.tenantId}>
                    <TableCell>
                      <p className="font-semibold text-sm">{t.tenantName}</p>
                      <p className="text-xs text-muted-foreground">{t.tenantEmail}</p>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">{t.perVm.length}</TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatHours(t.runningHours)}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatCurrency(t.cpuCharge)}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatCurrency(t.ramCharge)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(t.totalAmount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
