'use client';

import { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/shared/EmptyState';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';
import type { PlacementPolicy } from '@/config/systemConfig';
import type { SystemSettingsDTO } from '@/types';

const POLICIES: Array<{
  id: PlacementPolicy;
  title: string;
  tagline: string;
  details: string[];
}> = [
  {
    id: 'BEST_FIT',
    title: 'BEST_FIT (Default)',
    tagline: 'Packs workloads tightly to maximize consolidation headroom.',
    details: [
      'Filters to powered-on hosts with sufficient available vCPU and RAM.',
      'Selects the host leaving the LEAST remaining RAM after allocation.',
      'Tie-breaker 1: least remaining vCPU after allocation.',
      'Tie-breaker 2: deterministic lexicographical host ID order.',
    ],
  },
  {
    id: 'FIRST_FIT',
    title: 'FIRST_FIT',
    tagline: 'Fast deterministic placement onto the earliest eligible host.',
    details: [
      'Orders all hosts deterministically by host ID (host-01 → host-04).',
      'Selects the FIRST powered-on host that satisfies both vCPU and RAM.',
      'Minimizes scheduler scan time on large homogeneous clusters.',
      'Produces clear explanation showing how many hosts were inspected.',
    ],
  },
];

export default function AdminPlacementPage() {
  const [settings, setSettings] = useState<SystemSettingsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed to load settings.');
      setSettings(data.settings);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load placement settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updatePolicy = async (placementPolicy: PlacementPolicy) => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ placementPolicy }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed to update policy.');
      setSettings(data.settings);
      toast.success(`Active placement policy switched to ${placementPolicy}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update policy.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !settings) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Placement Engine"
        description="Configure the persistent scheduling algorithm used when provisioning or auto-migrating virtual machines."
        actions={
          settings ? (
            <Badge variant="default" className="px-3 py-1 font-mono">
              <ShieldCheck className="h-3.5 w-3.5" />
              Active: {settings.placementPolicy}
            </Badge>
          ) : null
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {POLICIES.map((p) => {
          const isActive = settings?.placementPolicy === p.id;
          return (
            <Card
              key={p.id}
              className={
                isActive ? 'border-primary ring-2 ring-primary/15 transition-all' : 'transition-all'
              }
            >
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="font-mono text-lg">{p.title}</CardTitle>
                    <CardDescription className="mt-1">{p.tagline}</CardDescription>
                  </div>
                  {isActive ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Active
                    </Badge>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-sm text-muted-foreground">
                  {p.details.map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  className="w-full"
                  variant={isActive ? 'secondary' : 'default'}
                  disabled={isActive || saving}
                  onClick={() => updatePolicy(p.id)}
                >
                  {isActive ? 'Currently Active Policy' : `Activate ${p.id}`}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
