'use client';

import { useState, useEffect } from 'react';
import { formatLocalDateTime, formatLocalShortDate } from '@/lib/formatters';

export function LocalTime({
  value,
  short = false,
}: {
  value: string | null | undefined;
  short?: boolean;
}) {
  const [formatted, setFormatted] = useState<string>('—');

  useEffect(() => {
    setFormatted(short ? formatLocalShortDate(value) : formatLocalDateTime(value));
  }, [value, short]);

  return <span suppressHydrationWarning>{formatted}</span>;
}
