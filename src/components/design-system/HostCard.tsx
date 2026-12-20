'use client';

import { ArrowUpRight, Server } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ResourceProgress } from '@/components/design-system/ResourceProgress';
import { StatusBadge } from '@/components/design-system/StatusBadge';
import type { HostDTO } from '@/types';

export function HostCard({
  host,
  onViewDetails,
  action,
}: {
  host: HostDTO;
  onViewDetails?: (host: HostDTO) => void;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-[#ECEAE4] bg-white p-5 shadow-card transition-all duration-200 hover:border-[#DCD9D0] hover:shadow-elevated/40">
      <div className="flex items-start justify-between gap-2 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F2] text-[#6D828B] border border-[#E7E5DF]">
            <Server className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-[#342E1E]">{host.name}</p>
            <p className="text-[11.5px] text-[#7C7667]">{host.hostId}</p>
          </div>
        </div>
        <StatusBadge status={host.powerStatus} />
      </div>

      <div className="space-y-3.5 py-2">
        <ResourceProgress
          label="Virtual CPU"
          used={host.allocatedCpu}
          total={host.virtualCpuCapacity}
          unit="vCPU"
          pct={host.cpuUtilisationPct}
          variant="cpu"
        />
        <ResourceProgress
          label="Physical RAM"
          used={host.allocatedRam}
          total={host.physicalRamGb}
          unit="GB"
          pct={host.ramUtilisationPct}
          variant="ram"
        />
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F0EEE8] pt-3.5">
        <div className="text-[12px] text-[#6B6454]">
          <strong className="font-semibold text-[#342E1E] tabular-nums">
            {host.runningVmCount ?? 0}
          </strong>{' '}
          assigned VM{(host.runningVmCount ?? 0) === 1 ? '' : 's'}
        </div>
        <div className="flex items-center gap-2">
          {action}
          {onViewDetails ? (
            <Button size="sm" variant="outline" onClick={() => onViewDetails(host)}>
              View details
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
