'use client';

import { useState } from 'react';
import { Minimize2, Play, Search, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatCard } from '@/components/shared/StatCard';
import { PageHeader } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCurrency } from '@/lib/formatters';
import type { ConsolidationResultDTO } from '@/types';

export default function AdminConsolidationPage() {
  const [result, setResult] = useState<ConsolidationResultDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const run = async (dryRun: boolean) => {
    setLoading(true);
    try {
      const res = await fetch('/api/consolidation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dryRun }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Consolidation failed.');
      setResult(data);
      toast.success(data.message);
      setConfirmOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Consolidation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workload Consolidation"
        description="First-Fit Decreasing bin-packing packs running VMs onto fewer physical hosts, powers off empty nodes, and estimates energy savings."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => run(true)} disabled={loading}>
              <Search className="h-4 w-4" />
              {loading ? 'Analyzing…' : 'Preview Plan (Dry Run)'}
            </Button>
            <Button onClick={() => setConfirmOpen(true)} disabled={loading}>
              <Play className="h-4 w-4" />
              Execute Consolidation
            </Button>
          </div>
        }
      />

      {result ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title={result.dryRun ? 'Planned Moves' : 'Executed Moves'}
              value={result.dryRun ? result.plannedMoves.length : result.executedMoves.length}
              subtitle="Capacity-validated live migrations"
              icon={Minimize2}
              accent="blue"
            />
            <StatCard
              title={result.dryRun ? 'Hosts to Power Off' : 'Hosts Powered Off'}
              value={result.dryRun ? result.hostsToPowerOff.length : result.hostsPoweredOff.length}
              subtitle={
                (result.dryRun ? result.hostsToPowerOff : result.hostsPoweredOff).join(', ') ||
                'None'
              }
              icon={Zap}
              accent="emerald"
            />
            <StatCard
              title="Est. Power Saved"
              value={`${result.estimatedWattsSaved} W`}
              subtitle={`${result.estimatedKwhPerDaySaved} kWh / day`}
              icon={Zap}
              accent="amber"
            />
            <StatCard
              title="Est. Cost Saved"
              value={formatCurrency(result.estimatedInrPerDaySaved)}
              subtitle="Per day at ₹8/kWh tariff"
              icon={Zap}
              accent="indigo"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{result.dryRun ? 'Proposed Migration Plan' : 'Consolidation Results'}</CardTitle>
              <CardDescription>{result.message}</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {(result.dryRun ? result.plannedMoves : result.executedMoves).length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  No VM migrations required.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>VM</TableHead>
                      <TableHead>Spec</TableHead>
                      <TableHead>Source Host</TableHead>
                      <TableHead>Destination Host</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(result.dryRun ? result.plannedMoves : result.executedMoves).map((m) => (
                      <TableRow key={m.vmId}>
                        <TableCell>
                          <p className="font-semibold text-sm">{m.vmName}</p>
                          <p className="font-mono text-xs text-muted-foreground">{m.vmId}</p>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {m.cpu} vCPU · {m.ram} GB
                        </TableCell>
                        <TableCell className="font-mono text-xs">{m.sourceHostId}</TableCell>
                        <TableCell className="text-[12.5px] font-semibold text-[#6D828B]">
                          {m.destinationHostId}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <Card className="border-dashed">
          <CardContent className="py-14 text-center space-y-2">
            <Minimize2 className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="font-semibold">Ready to optimize cluster utilization</p>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Run a Dry Run preview first to inspect exact VM migrations and estimated energy
              savings without modifying any host or VM state.
            </p>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Execute cluster consolidation?"
        description="This will atomically live migrate VMs onto fewer physical hosts and power off any newly emptied nodes. No host capacity limits will ever be exceeded."
        confirmLabel="Execute Consolidation"
        loading={loading}
        onConfirm={() => run(false)}
      />
    </div>
  );
}
