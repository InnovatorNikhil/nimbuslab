'use client';

import { useEffect, useState, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/shared/EmptyState';
import { EventLogTable } from '@/components/events/EventLogTable';
import { DashboardSkeleton } from '@/components/shared/LoadingSkeletons';
import { EVENT_TYPES } from '@/config/systemConfig';
import type { EventDTO } from '@/types';

export default function AdminEventsPage() {
  const [events, setEvents] = useState<EventDTO[]>([]);
  const [eventType, setEventType] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '100' });
      if (eventType) qs.set('eventType', eventType);
      const res = await fetch(`/api/events?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Failed to load events.');
      setEvents(data.events);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load events.');
    } finally {
      setLoading(false);
    }
  }, [eventType]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && events.length === 0) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Event Logs"
        description="Immutable append-only lifecycle log serving as the single source of truth for auditing and billing."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="h-9 rounded-md border border-input bg-card px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All Event Types</option>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
              Refresh
            </Button>
          </div>
        }
      />

      <EventLogTable events={events} />
    </div>
  );
}
