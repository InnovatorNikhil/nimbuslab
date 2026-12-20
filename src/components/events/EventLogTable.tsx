'use client';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EventBadge } from '@/components/design-system/StatusBadge';
import { LocalTime } from '@/components/shared/LocalTime';
import type { EventDTO } from '@/types';

export function EventLogTable({
  events,
  title,
  compact = false,
}: {
  events: EventDTO[];
  title?: string;
  compact?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#ECEAE4] bg-white shadow-card">
      {title ? (
        <div className="flex items-center justify-between border-b border-[#F0EEE8] px-5 py-4 sm:px-6">
          <h3 className="text-[15px] font-semibold text-[#342E1E]">{title}</h3>
          <span className="text-[11.5px] text-[#7C7667]">{events.length} events</span>
        </div>
      ) : null}

      {events.length === 0 ? (
        <div className="py-12 text-center text-[13px] text-[#6B6454]">
          No events recorded yet.
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead>
              <TableHead>Description</TableHead>
              {!compact ? <TableHead>VM / Hosts</TableHead> : null}
              {!compact ? <TableHead>Actor</TableHead> : null}
              <TableHead className="text-right">Timestamp</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {events.map((evt) => (
              <TableRow key={evt.eventId}>
                <TableCell className="whitespace-nowrap">
                  <EventBadge eventType={evt.eventType} />
                </TableCell>
                <TableCell className="max-w-md text-[12.5px] text-[#4A4331] leading-relaxed">
                  {evt.message}
                </TableCell>
                {!compact ? (
                  <TableCell className="whitespace-nowrap text-[12px] text-[#6B6454]">
                    <div className="font-medium text-[#342E1E]">{evt.vmId ?? '—'}</div>
                    {evt.sourceHostId || evt.destinationHostId ? (
                      <div className="text-[11px] text-[#7C7667]">
                        {evt.sourceHostId ?? '∅'} → {evt.destinationHostId ?? '∅'}
                      </div>
                    ) : null}
                  </TableCell>
                ) : null}
                {!compact ? (
                  <TableCell className="whitespace-nowrap text-[12px] text-[#6B6454]">
                    <div className="text-[#342E1E]">{evt.actorEmail}</div>
                    <div className="text-[10.5px] font-medium uppercase tracking-wide text-[#8A8374]">
                      {evt.actorRole}
                    </div>
                  </TableCell>
                ) : null}
                <TableCell className="whitespace-nowrap text-right text-[12px] text-[#7C7667] tabular-nums">
                  <LocalTime value={evt.timestamp} short={compact} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
