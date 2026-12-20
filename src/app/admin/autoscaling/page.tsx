'use client';

import { useEffect, useState, useCallback } from 'react';
import { Play, PlusCircle, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { PageHeader, EmptyState } from '@/components/shared/EmptyState';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';
import { SYSTEM_CONFIG } from '@/config/systemConfig';
import type { AutoScalingGroupDTO, OSImageDTO } from '@/types';

export default function AdminAutoScalingPage() {
  const [groups, setGroups] = useState<AutoScalingGroupDTO[]>([]);
  const [images, setImages] = useState<OSImageDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);

  const [name, setName] = useState('web-tier-asg');
  const [osImageId, setOsImageId] = useState('ubuntu-24-04');
  const [cpuPerInstance, setCpuPerInstance] = useState(2);
  const [ramPerInstance, setRamPerInstance] = useState(4);
  const [cpuThresholdPct, setCpuThresholdPct] = useState(50);
  const [maxInstances, setMaxInstances] = useState(4);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [gRes, iRes] = await Promise.all([
        fetch('/api/autoscaling', { cache: 'no-store' }),
        fetch('/api/images', { cache: 'no-store' }),
      ]);
      const gData = await gRes.json();
      const iData = await iRes.json();
      if (!gRes.ok) throw new Error(gData?.error?.message ?? 'Failed to load groups.');
      setGroups(gData.groups);
      if (iRes.ok) setImages(iData.images);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load auto-scaling groups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch('/api/autoscaling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          osImageId,
          cpuPerInstance: Number(cpuPerInstance),
          ramPerInstance: Number(ramPerInstance),
          cpuThresholdPct: Number(cpuThresholdPct),
          minInstances: 1,
          maxInstances: Number(maxInstances),
          cooldownSeconds: 30,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed to create group.');
      toast.success(`Created auto-scaling group "${data.group.name}".`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create group.');
    } finally {
      setCreating(false);
    }
  };

  const evaluate = async (groupId: string) => {
    setEvaluatingId(groupId);
    try {
      const res = await fetch(`/api/autoscaling/${groupId}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Evaluation failed.');
      if (data.triggered) {
        toast.success(data.reason);
      } else {
        toast.info(data.reason);
      }
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluatingId(null);
    }
  };

  if (loading && groups.length === 0 && images.length === 0) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Auto-Scaling Groups"
        description="Define VM launch templates and CPU utilisation thresholds that trigger capacity-safe scale-out events."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>New Auto-Scaling Group</CardTitle>
            <CardDescription>Scales out using the active cluster placement engine.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="asg-name">Group Name</Label>
                <Input id="asg-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="asg-img">OS Image Template</Label>
                <select
                  id="asg-img"
                  value={osImageId}
                  onChange={(e) => setOsImageId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-card px-3 text-sm"
                >
                  {(images.length > 0 ? images : SYSTEM_CONFIG.initialOsImages).map((img) => (
                    <option key={img.imageId} value={img.imageId}>
                      {img.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="asg-cpu">vCPU / VM</Label>
                  <Input
                    id="asg-cpu"
                    type="number"
                    min={1}
                    max={SYSTEM_CONFIG.vmLimits.maxCpu}
                    value={cpuPerInstance}
                    onChange={(e) => setCpuPerInstance(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="asg-ram">RAM GB / VM</Label>
                  <Input
                    id="asg-ram"
                    type="number"
                    min={1}
                    max={SYSTEM_CONFIG.vmLimits.maxRamGb}
                    value={ramPerInstance}
                    onChange={(e) => setRamPerInstance(Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="asg-thresh">CPU Threshold %</Label>
                  <Input
                    id="asg-thresh"
                    type="number"
                    min={10}
                    max={95}
                    value={cpuThresholdPct}
                    onChange={(e) => setCpuThresholdPct(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="asg-max">Max Instances</Label>
                  <Input
                    id="asg-max"
                    type="number"
                    min={1}
                    max={20}
                    value={maxInstances}
                    onChange={(e) => setMaxInstances(Number(e.target.value))}
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={creating}>
                <PlusCircle className="h-4 w-4" />
                {creating ? 'Creating…' : 'Create Group'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-2 space-y-4">
          {groups.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No auto-scaling groups configured"
              description="Create a group on the left to monitor average cluster CPU utilisation and automatically launch new instances when thresholds are exceeded."
            />
          ) : (
            groups.map((g) => (
              <Card key={g.groupId}>
                <CardContent className="p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-base">{g.name}</p>
                      <Badge variant="success">{g.status}</Badge>
                      <span className="font-mono text-xs text-muted-foreground">{g.groupId}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Template: {g.osImageName} · {g.cpuPerInstance} vCPU · {g.ramPerInstance} GB RAM
                      · Trigger ≥ <span className="font-semibold text-foreground">{g.cpuThresholdPct}% CPU</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Active Instances: <span className="font-semibold text-foreground">{g.currentInstanceCount}</span> / {g.maxInstances} · Cooldown {g.cooldownSeconds}s
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => evaluate(g.groupId)}
                    disabled={evaluatingId === g.groupId}
                  >
                    <Play className="h-3.5 w-3.5" />
                    {evaluatingId === g.groupId ? 'Evaluating…' : 'Evaluate Now'}
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
