'use client';

import { Cpu, HardDrive, Play, Server, Square, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/design-system/StatusBadge';
import { LocalTime } from '@/components/shared/LocalTime';
import type { VirtualMachineDTO } from '@/types';

export function VMCard({
  vm,
  busy,
  onStart,
  onStop,
  onTerminate,
}: {
  vm: VirtualMachineDTO;
  busy?: boolean;
  onStart?: () => void;
  onStop?: () => void;
  onTerminate?: () => void;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-[#ECEAE4] bg-white p-5 shadow-card transition-all duration-200 hover:border-[#DCD9D0] hover:shadow-elevated/40">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-semibold text-[#342E1E]">{vm.name}</h3>
          <p className="mt-0.5 text-[11.5px] text-[#7C7667]">{vm.vmId}</p>
        </div>
        <StatusBadge status={vm.status} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-[#F8F8F5] p-3.5 text-[12px]">
        <div className="flex items-center gap-2 text-[#4A4331]">
          <Cpu className="h-3.5 w-3.5 text-[#6D828B]" />
          <span className="font-semibold tabular-nums">{vm.cpu} vCPU</span>
        </div>
        <div className="flex items-center gap-2 text-[#4A4331]">
          <HardDrive className="h-3.5 w-3.5 text-[#728A69]" />
          <span className="font-semibold tabular-nums">{vm.ram} GB RAM</span>
        </div>
        <div className="col-span-2 flex items-center gap-2 text-[#6B6454]">
          <Server className="h-3.5 w-3.5 text-[#8D6E52]" />
          <span>
            Host: <strong className="font-medium text-[#342E1E]">{vm.hostId}</strong>
          </span>
        </div>
      </div>

      <div className="mt-3.5 flex-1 space-y-1 text-[12px] text-[#6B6454]">
        <p>
          OS: <span className="font-medium text-[#342E1E]">{vm.osImageName}</span>
        </p>
        <p>
          Created:{' '}
          <span className="text-[#342E1E]">
            <LocalTime value={vm.createdAt} short />
          </span>
        </p>
        {vm.placementReason ? (
          <p className="pt-1.5 text-[11px] leading-relaxed text-[#7C7667] line-clamp-2">
            {vm.placementReason}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex items-center gap-2 border-t border-[#F0EEE8] pt-3.5">
        {vm.status === 'STOPPED' && onStart ? (
          <Button size="sm" variant="slate" className="flex-1" disabled={busy} onClick={onStart}>
            <Play className="h-3.5 w-3.5" />
            Start
          </Button>
        ) : null}
        {vm.status === 'RUNNING' && onStop ? (
          <Button size="sm" variant="outline" className="flex-1" disabled={busy} onClick={onStop}>
            <Square className="h-3.5 w-3.5" />
            Stop
          </Button>
        ) : null}
        {vm.status !== 'TERMINATED' && onTerminate ? (
          <Button size="sm" variant="destructive" disabled={busy} onClick={onTerminate}>
            <Trash2 className="h-3.5 w-3.5" />
            Terminate
          </Button>
        ) : vm.status === 'TERMINATED' ? (
          <span className="text-[11.5px] text-[#7C7667]">
            Terminated · Billing &amp; history preserved
          </span>
        ) : null}
      </div>
    </div>
  );
}
