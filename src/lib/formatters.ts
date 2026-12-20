import { SYSTEM_CONFIG } from '@/config/systemConfig';

export function formatCurrency(amount: number, decimals = SYSTEM_CONFIG.billing.displayDecimals): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${SYSTEM_CONFIG.billing.currencySymbol}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatHours(hours: number): string {
  const safe = Number.isFinite(hours) ? Math.max(0, hours) : 0;
  if (safe < 1 && safe > 0) {
    const minutes = safe * 60;
    if (minutes < 1) {
      return `${Math.round(minutes * 60)}s`;
    }
    return `${minutes.toFixed(1)} min`;
  }
  return `${safe.toFixed(2)} hrs`;
}

export function formatLocalDateTime(isoUtc: string | Date | null | undefined): string {
  if (!isoUtc) return '—';
  const date = typeof isoUtc === 'string' ? new Date(isoUtc) : isoUtc;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export function formatLocalShortDate(isoUtc: string | Date | null | undefined): string {
  if (!isoUtc) return '—';
  const date = typeof isoUtc === 'string' ? new Date(isoUtc) : isoUtc;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
