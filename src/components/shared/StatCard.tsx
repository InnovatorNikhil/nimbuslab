'use client';

import type { LucideIcon } from 'lucide-react';
import { MetricCard, type MetricTone } from '@/components/design-system/MetricCard';

const ACCENT_TO_TONE: Record<string, MetricTone> = {
  blue: 'slate',
  emerald: 'sage',
  amber: 'mustard',
  slate: 'olive',
  indigo: 'beige',
  rose: 'terracotta',
};

export function StatCard({
  title,
  value,
  subtitle,
  icon,
  accent = 'blue',
  trend,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  accent?: 'blue' | 'emerald' | 'amber' | 'slate' | 'indigo' | 'rose';
  trend?: string;
}) {
  return (
    <MetricCard
      label={title}
      value={value}
      subtitle={subtitle}
      icon={icon}
      tone={ACCENT_TO_TONE[accent] ?? 'slate'}
      trend={trend}
    />
  );
}
