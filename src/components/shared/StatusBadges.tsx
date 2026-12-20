'use client';

export { StatusBadge, EventBadge as EventTypeBadge } from '@/components/design-system/StatusBadge';
import { StatusBadge } from '@/components/design-system/StatusBadge';
import type { HostPowerStatus, VmLifecycleStatus } from '@/config/systemConfig';

export function VmStatusBadge({ status }: { status: VmLifecycleStatus }) {
  return <StatusBadge status={status} />;
}

export function HostPowerBadge({ status }: { status: HostPowerStatus }) {
  return <StatusBadge status={status} />;
}
