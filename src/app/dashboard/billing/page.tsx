'use client';

import { useEffect, useState, useCallback } from 'react';
import { Clock, Cpu, HardDrive, ReceiptIndianRupee, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
import { VmStatusBadge } from '@/components/shared/StatusBadges';
import { LocalTime } from '@/components/shared/LocalTime';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';
import { formatCurrency, formatHours } from '@/lib/formatters';
import type { TenantBillingDTO } from '@/types';

export default function StudentBillingPage() {
  const [billing, setBilling] = useState<TenantBillingDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/tenants/me/bill', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed to load billing.');
      setBilling(data.billing);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load billing.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !billing) return <DashboardSkeleton />;
  if (!billing) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Billing & Usage"
        description={`Calculated strictly from your actual RUNNING intervals (₹${billing.cpuRate}/vCPU-hr · ₹${billing.ramRate}/GB-hr).`}
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            Recalculate
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Amount"
          value={formatCurrency(billing.totalAmount)}
          subtitle="Live accrued + closed intervals"
          icon={ReceiptIndianRupee}
          accent="emerald"
        />
        <StatCard
          title="CPU Charges"
          value={formatCurrency(billing.cpuCharge)}
          subtitle={`₹${billing.cpuRate} / vCPU-hour`}
          icon={Cpu}
          accent="blue"
        />
        <StatCard
          title="RAM Charges"
          value={formatCurrency(billing.ramCharge)}
          subtitle={`₹${billing.ramRate} / GB-hour`}
          icon={HardDrive}
          accent="indigo"
        />
        <StatCard
          title="Running Hours"
          value={formatHours(billing.runningHours)}
          subtitle="Stopped periods never billed"
          icon={Clock}
          accent="slate"
        />
      </div>

      {/* Per-VM Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Per-VM Cost Breakdown</CardTitle>
          <CardDescription>Terminated VMs keep their billing records for auditability.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {billing.perVm.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No virtual machines billed yet.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>VM</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Spec</TableHead>
                  <TableHead>Running Time</TableHead>
                  <TableHead>CPU Charge</TableHead>
                  <TableHead>RAM Charge</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {billing.perVm.map((v) => (
                  <TableRow key={v.vmId}>
                    <TableCell>
                      <p className="font-semibold text-sm">{v.vmName}</p>
                      <p className="font-mono text-xs text-muted-foreground">{v.vmId}</p>
                    </TableCell>
                    <TableCell>
                      <VmStatusBadge status={v.status} />
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {v.cpu} vCPU · {v.ram} GB
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatHours(v.runningHours)}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatCurrency(v.cpuCharge)}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatCurrency(v.ramCharge)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(v.totalCharge)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Interval History */}
      <Card>
        <CardHeader>
          <CardTitle>Billing Interval History</CardTitle>
          <CardDescription>Exact running intervals reconstructed from immutable lifecycle events (displayed in your local timezone).</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {billing.history.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No running intervals recorded yet.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>VM</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Ended</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Charge</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {billing.history.map((i) => (
                  <TableRow key={i.startEventId}>
                    <TableCell className="text-xs font-medium">{i.vmName}</TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      <LocalTime value={i.startedAt} short />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {i.isOpen ? 'Active (Now)' : <LocalTime value={i.endedAt} short />}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatHours(i.durationHours)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={i.isOpen ? 'success' : 'muted'}>
                        {i.isOpen ? 'LIVE' : 'CLOSED'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums">
                      {formatCurrency(i.totalCharge)}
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
