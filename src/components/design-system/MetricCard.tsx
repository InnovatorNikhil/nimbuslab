'use client';

import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type MetricTone = 'slate' | 'sage' | 'mustard' | 'beige' | 'terracotta' | 'olive';

const TONE_STYLES: Record<
  MetricTone,
  { card: string; iconWrap: string; label: string; trend: string }
> = {
  slate: {
    card: 'bg-gradient-to-br from-[#EEF2F3] to-[#F7F9F9] border-[#DFE6E8]',
    iconWrap: 'bg-white text-[#6D828B] border-[#DCE3E6]',
    label: 'text-[#556870]',
    trend: 'bg-white/80 text-[#4F636B]',
  },
  sage: {
    card: 'bg-gradient-to-br from-[#EFF3ED] to-[#F8FAF7] border-[#DFE6DC]',
    iconWrap: 'bg-white text-[#5F7B56] border-[#DCE4D9]',
    label: 'text-[#4F6449]',
    trend: 'bg-white/80 text-[#4B6B43]',
  },
  mustard: {
    card: 'bg-gradient-to-br from-[#FBF3E4] to-[#FDF9F0] border-[#EFE2C6]',
    iconWrap: 'bg-white text-[#B28135] border-[#EDE0C4]',
    label: 'text-[#7F5E24]',
    trend: 'bg-white/80 text-[#916A25]',
  },
  beige: {
    card: 'bg-gradient-to-br from-[#F7F1EB] to-[#FCF9F6] border-[#EAE0D5]',
    iconWrap: 'bg-white text-[#8D6E52] border-[#E7DCCF]',
    label: 'text-[#6F5640]',
    trend: 'bg-white/80 text-[#735A43]',
  },
  terracotta: {
    card: 'bg-gradient-to-br from-[#F8ECE8] to-[#FCF6F4] border-[#EBD8D1]',
    iconWrap: 'bg-white text-[#AE5641] border-[#E8D3CB]',
    label: 'text-[#874332]',
    trend: 'bg-white/80 text-[#9A4B38]',
  },
  olive: {
    card: 'bg-gradient-to-br from-[#F2F0EA] to-[#FAF9F6] border-[#E5E1D6]',
    iconWrap: 'bg-white text-[#342E1E] border-[#E2DDD0]',
    label: 'text-[#5D5645]',
    trend: 'bg-white/80 text-[#4A4331]',
  },
};

export function MetricCard({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = 'slate',
  trend,
  className,
}: {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: MetricTone;
  trend?: string;
  className?: string;
}) {
  const styles = TONE_STYLES[tone];

  return (
    <div
      className={cn(
        'rounded-2xl border p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card',
        styles.card,
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-xl border shadow-sm', styles.iconWrap)}>
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </div>
        {trend ? (
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap',
              styles.trend
            )}
          >
            {trend}
          </span>
        ) : null}
      </div>

      <div className="mt-4 space-y-1">
        <p className={cn('text-[12px] font-medium', styles.label)}>{label}</p>
        <p className="text-[26px] font-semibold leading-tight tracking-tight text-[#342E1E] tabular-nums">
          {value}
        </p>
        {subtitle ? (
          <p className="text-[11.5px] text-[#6B6454] truncate">{subtitle}</p>
        ) : null}
      </div>
    </div>
  );
}
