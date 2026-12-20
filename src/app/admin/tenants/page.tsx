'use client';

import { useEffect, useState, useCallback } from 'react';
import { RefreshCw, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageHeader, EmptyState } from '@/components/shared/EmptyState';
import { LocalTime } from '@/components/shared/LocalTime';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';
import { formatCurrency } from '@/lib/formatters';
import type { TenantDirectoryItemDTO } from '@/types';

export default function AdminTenantsPage() {
  const [tenants, setTenants] = useState<TenantDirectoryItemDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/tenants', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed to load tenants.');
      setTenants(data.tenants);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load tenants.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && tenants.length === 0) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenants Directory"
        description="View isolated student tenant accounts, resource usage, and cumulative billing."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            Refresh
          </Button>
        }
      />

      {tenants.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No student tenants registered yet"
          description="Tenants who register via the student portal will appear here automatically."
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Roll No.</TableHead>
                  <TableHead>VMs (Run / Stop / Term)</TableHead>
                  <TableHead>Active Allocation</TableHead>
                  <TableHead>Total Bill</TableHead>
                  <TableHead className="text-right">Joined</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tenants.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>
                      <p className="font-semibold text-sm">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{t.email}</p>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{t.rollNo || '—'}</TableCell>
                    <TableCell className="text-xs tabular-nums">
                      <span className="text-[#4B6B43] font-semibold">{t.runningVms}</span> /{' '}
                      <span className="text-[#9A6F26] font-semibold">{t.stoppedVms}</span> /{' '}
                      <span className="text-[#AE5641]">{t.terminatedVms}</span>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {t.allocatedCpu} vCPU · {t.allocatedRam} GB
                    </TableCell>
                    <TableCell className="font-semibold tabular-nums">
                      {formatCurrency(t.totalBill)}
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                      <LocalTime value={t.createdAt} short />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
