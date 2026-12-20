'use client';

import { toast } from 'sonner';

export const NotificationToast = {
  success: (message: string, description?: string) => toast.success(message, { description }),
  error: (message: string, description?: string) => toast.error(message, { description }),
  info: (message: string, description?: string) => toast.info(message, { description }),
};

export { MetricCard } from './MetricCard';
export type { MetricTone } from './MetricCard';
export { HostCard } from './HostCard';
export { VMCard } from './VMCard';
export { StatusBadge, EventBadge } from './StatusBadge';
export { ResourceProgress } from './ResourceProgress';
export { ChartCard, DataTable } from './ChartCard';
export { EmptyState, PageHeader } from '@/components/shared/EmptyState';
export { DashboardSkeleton as LoadingSkeleton } from '@/components/shared/LoadingSkeletons';
export { ConfirmDialog as ConfirmationDialog } from '@/components/shared/ConfirmDialog';
