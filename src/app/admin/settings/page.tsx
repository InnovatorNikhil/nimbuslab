'use client';

import { useEffect, useState, useCallback } from 'react';
import { Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/EmptyState';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';

interface SettingsPayload {
  settings: {
    placementPolicy: 'BEST_FIT' | 'FIRST_FIT';
    autoMigrateOnStart: boolean;
    updatedAt: string;
  };
  infrastructure: {
    physicalHostCount: number;
    physicalCpuCoresPerHost: number;
    cpuOvercommitRatio: number;
    virtualCpuCapacityPerHost: number;
    physicalRamGbPerHost: number;
    ramOvercommitEnabled: boolean;
    cpuCostPerVcpuHour: number;
    ramCostPerGbHour: number;
    currencySymbol: string;
  };
}

export default function AdminSettingsPage() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to load settings.');
      setData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleAutoMigrate = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoMigrateOnStart: !data.settings.autoMigrateOnStart }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Update failed.');
      setData((prev) => (prev ? { ...prev, settings: json.settings } : prev));
      toast.success(
        `Auto-migrate on VM start ${json.settings.autoMigrateOnStart ? 'enabled' : 'disabled'}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <DashboardSkeleton />;
  if (!data) return null;

  const { infrastructure, settings } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Settings"
        description="Read-only hardware limits sourced from src/config/systemConfig.ts plus persistent runtime behaviors."
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Central Infrastructure Spec</CardTitle>
            <CardDescription>Immutable constants defined in central configuration.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {[
              ['Physical Hosts', `${infrastructure.physicalHostCount}`],
              ['Physical CPU / Host', `${infrastructure.physicalCpuCoresPerHost} cores`],
              ['CPU Overcommit Ratio', `${infrastructure.cpuOvercommitRatio}×`],
              ['Virtual CPU / Host', `${infrastructure.virtualCpuCapacityPerHost} vCPU`],
              ['Physical RAM / Host', `${infrastructure.physicalRamGbPerHost} GB`],
              ['RAM Overcommit', infrastructure.ramOvercommitEnabled ? 'Enabled' : 'Disabled'],
              ['CPU Billing Rate', `${infrastructure.currencySymbol}${infrastructure.cpuCostPerVcpuHour} / vCPU-hour`],
              ['RAM Billing Rate', `${infrastructure.currencySymbol}${infrastructure.ramCostPerGbHour} / GB-hour`],
            ].map(([label, val]) => (
              <div key={label} className="flex items-center justify-between border-b border-border/60 pb-2 last:border-0">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-mono font-semibold">{val}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary" />
              Runtime Behavior
            </CardTitle>
            <CardDescription>Persistent cluster flags stored in MongoDB.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="rounded-xl border border-[#ECEAE4] bg-[#F8F8F5] p-4 space-y-2">
              <p className="text-sm font-semibold">Auto-Migrate on VM Restart</p>
              <p className="text-xs text-muted-foreground">
                When a stopped VM&apos;s assigned host is full, automatically place it onto another
                eligible powered-on host instead of rejecting the restart.
              </p>
              <div className="pt-2">
                <Button
                  size="sm"
                  variant={settings.autoMigrateOnStart ? 'default' : 'outline'}
                  onClick={toggleAutoMigrate}
                  disabled={saving}
                >
                  {settings.autoMigrateOnStart ? 'Enabled — Click to Disable' : 'Disabled — Click to Enable'}
                </Button>
              </div>
            </div>

            <div className="rounded-xl border border-[#ECEAE4] bg-[#F8F8F5] p-4 text-xs text-[#6B6454]">
              Active placement policy:{' '}
              <span className="font-mono font-semibold text-foreground">
                {settings.placementPolicy}
              </span>{' '}
              (manage this from the Placement Engine page).
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
