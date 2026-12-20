'use client';

import { Badge } from '@/components/ui/badge';
import type { EventType, HostPowerStatus, VmLifecycleStatus } from '@/config/systemConfig';

export function StatusBadge({ status }: { status: VmLifecycleStatus | HostPowerStatus }) {
  if (status === 'RUNNING' || status === 'ON') {
    return (
      <Badge variant="success">
        <span className="h-1.5 w-1.5 rounded-full bg-[#5F8654]" />
        {status === 'ON' ? 'Active' : 'RUNNING'}
      </Badge>
    );
  }
  if (status === 'STOPPED' || status === 'OFF') {
    return (
      <Badge variant="muted">
        <span className="h-1.5 w-1.5 rounded-full bg-[#9FA1A5]" />
        {status === 'OFF' ? 'Powered Off' : 'STOPPED'}
      </Badge>
    );
  }
  return (
    <Badge variant="destructive">
      <span className="h-1.5 w-1.5 rounded-full bg-[#AE5641]" />
      TERMINATED
    </Badge>
  );
}

export function EventBadge({ eventType }: { eventType: EventType }) {
  const variant = eventType.includes('REJECTED')
    ? 'destructive'
    : eventType.includes('TERMINATED') || eventType.includes('OFF')
      ? 'muted'
      : eventType.includes('STOPPED')
        ? 'warning'
        : eventType.includes('MIGRATED') ||
            eventType.includes('CONSOLIDATION') ||
            eventType.includes('AUTO_SCALING') ||
            eventType.includes('POLICY')
          ? 'default'
          : 'success';

  return (
    <Badge variant={variant} className="text-[10.5px] font-medium tracking-wide">
      {eventType}
    </Badge>
  );
}
