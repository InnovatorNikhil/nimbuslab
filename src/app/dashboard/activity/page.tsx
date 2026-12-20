'use client';

import { useEffect, useState, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/EmptyState';
import { EventLogTable } from '@/components/events/EventLogTable';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';
import type { EventDTO } from '@/types';

export default function StudentActivityPage() {
  const [events, setEvents] = useState<EventDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/events?limit=100', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed to load activity.');
      setEvents(data.events);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load activity history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && events.length === 0) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity History"
        description="Complete chronological audit trail of your VM provisioning, lifecycle actions, and rejections."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            Refresh
          </Button>
        }
      />

      <EventLogTable events={events} />
    </div>
  );
}
