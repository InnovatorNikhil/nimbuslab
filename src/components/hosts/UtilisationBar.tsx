'use client';

import { ResourceProgress } from '@/components/design-system/ResourceProgress';

export function UtilisationBar({
  label,
  used,
  total,
  unit,
  pct,
}: {
  label: string;
  used: number;
  total: number;
  unit: string;
  pct: number;
}) {
  const variant = label.toLowerCase().includes('ram') ? 'ram' : 'cpu';
  return (
    <ResourceProgress label={label} used={used} total={total} unit={unit} pct={pct} variant={variant} />
  );
}
