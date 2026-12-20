'use client';

import { cn } from '@/lib/utils';

export function ResourceProgress({
  label,
  used,
  total,
  unit,
  pct,
  variant = 'cpu',
}: {
  label: string;
  used: number;
  total: number;
  unit: string;
  pct: number;
  variant?: 'cpu' | 'ram';
}) {
  const clamped = Math.min(100, Math.max(0, pct));
  const fillClass =
    clamped >= 85
      ? 'bg-[#AE5641]'
      : variant === 'cpu'
        ? 'bg-[#6D828B]'
        : 'bg-[#A7B5A0]';

  const trackClass = variant === 'cpu' ? 'bg-[#EEF2F3]' : 'bg-[#EFF3ED]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-medium text-[#4A4331]">{label}</span>
        <span className="tabular-nums text-[#6B6454]">
          <strong className="font-semibold text-[#342E1E]">{used}</strong> / {total} {unit} ·{' '}
          {clamped.toFixed(0)}%
        </span>
      </div>
      <div className={cn('h-2 w-full overflow-hidden rounded-full', trackClass)}>
        <div
          className={cn('h-full rounded-full transition-all duration-300', fillClass)}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
