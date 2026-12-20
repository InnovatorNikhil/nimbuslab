'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Cpu,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Minimize2,
  PlusCircle,
  ReceiptIndianRupee,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/config/systemConfig';

export interface NavItem {
  label: string;
  href: string;
  icon: keyof typeof ICONS;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

const ICONS = {
  LayoutDashboard,
  Server,
  Cpu,
  Users,
  ShieldCheck,
  ArrowLeftRight,
  ReceiptIndianRupee,
  Activity,
  BarChart3,
  Minimize2,
  Sparkles,
  Settings,
  PlusCircle,
  HardDrive,
};

export const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    items: [{ label: 'Overview', href: '/admin', icon: 'LayoutDashboard' }],
  },
  {
    label: 'Infrastructure',
    items: [
      { label: 'Hosts', href: '/admin/hosts', icon: 'Server' },
      { label: 'Virtual Machines', href: '/admin/vms', icon: 'Cpu' },
      { label: 'Tenants', href: '/admin/tenants', icon: 'Users' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Placement Engine', href: '/admin/placement', icon: 'ShieldCheck' },
      { label: 'Live Migration', href: '/admin/migration', icon: 'ArrowLeftRight' },
      { label: 'Consolidation', href: '/admin/consolidation', icon: 'Minimize2' },
      { label: 'Auto Scaling', href: '/admin/autoscaling', icon: 'Sparkles' },
    ],
  },
  {
    label: 'Insights',
    items: [
      { label: 'Analytics', href: '/admin/analytics', icon: 'BarChart3' },
      { label: 'Billing', href: '/admin/billing', icon: 'ReceiptIndianRupee' },
      { label: 'Event Logs', href: '/admin/events', icon: 'Activity' },
    ],
  },
  {
    items: [{ label: 'Settings', href: '/admin/settings', icon: 'Settings' }],
  },
];

export const TENANT_NAV_GROUPS: NavGroup[] = [
  {
    items: [
      { label: 'Overview', href: '/dashboard', icon: 'LayoutDashboard' },
      { label: 'My Virtual Machines', href: '/dashboard/vms', icon: 'Cpu' },
      { label: 'Create VM', href: '/dashboard/create-vm', icon: 'PlusCircle' },
      { label: 'OS Images', href: '/dashboard/images', icon: 'HardDrive' },
      { label: 'Billing', href: '/dashboard/billing', icon: 'ReceiptIndianRupee' },
      { label: 'Activity History', href: '/dashboard/activity', icon: 'Activity' },
      { label: 'Account Settings', href: '/dashboard/settings', icon: 'Settings' },
    ],
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Sidebar({
  role,
  userName,
  userEmail,
  groups,
  collapsed,
  onToggleCollapse,
  onLogout,
  loggingOut,
  onNavigate,
  mobile = false,
}: {
  role: UserRole;
  userName: string;
  userEmail: string;
  groups: NavGroup[];
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onLogout: () => void;
  loggingOut: boolean;
  onNavigate?: () => void;
  mobile?: boolean;
}) {
  const pathname = usePathname();
  const isCompact = collapsed && !mobile;

  return (
    <div className="flex h-full flex-col bg-[#FCFCFA] text-[#342E1E]">
      {/* Brand Header */}
      <div
        className={cn(
          'flex h-[72px] items-center justify-between border-b border-[#ECEAE4] px-4',
          isCompact && 'justify-center px-2'
        )}
      >
        <Link
          href={role === 'ADMIN' ? '/admin' : '/dashboard'}
          onClick={onNavigate}
          className="flex items-center gap-2.5 min-w-0"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#342E1E] text-[#F5F5F2] shadow-sm">
            <Cloud className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </div>
          {!isCompact ? (
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold tracking-[0.06em] text-[#342E1E]">
                NIMBUSLAB
              </p>
              <p className="truncate text-[10.5px] text-[#7C7667]">
                Cloud Infrastructure Management
              </p>
            </div>
          ) : null}
        </Link>

        {mobile && onNavigate ? (
          <button
            onClick={onNavigate}
            className="rounded-lg p-1.5 text-[#6B6454] hover:bg-[#F0EFEA]"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group, gi) => (
          <div key={gi} className="space-y-1">
            {group.label && !isCompact ? (
              <p className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#9A9486]">
                {group.label}
              </p>
            ) : group.label && isCompact ? (
              <div className="mx-3 mb-2 border-t border-[#ECEAE4]" />
            ) : null}
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const isRoot = item.href === '/admin' || item.href === '/dashboard';
              const active = isRoot ? pathname === item.href : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  title={isCompact ? item.label : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all duration-150',
                    isCompact && 'justify-center px-0',
                    active
                      ? 'bg-[#342E1E] text-white shadow-sm'
                      : 'text-[#5C5546] hover:bg-[#F0EFEA] hover:text-[#342E1E]'
                  )}
                >
                  <Icon
                    className={cn('h-[17px] w-[17px] shrink-0', active ? 'text-[#E8DCC7]' : 'text-[#6D828B]')}
                    strokeWidth={1.8}
                  />
                  {!isCompact ? <span className="truncate">{item.label}</span> : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Collapse Toggle (Desktop) */}
      {!mobile && onToggleCollapse ? (
        <div className="px-3 pb-2">
          <button
            onClick={onToggleCollapse}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#ECEAE4] bg-white py-1.5 text-[11.5px] font-medium text-[#6B6454] transition-colors hover:bg-[#F5F5F2] hover:text-[#342E1E]"
          >
            {isCompact ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <>
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      ) : null}

      {/* Bottom Profile Card */}
      <div className="border-t border-[#ECEAE4] p-3">
        <div
          className={cn(
            'flex items-center gap-2.5 rounded-xl bg-[#F5F5F2] p-2.5',
            isCompact && 'justify-center p-2'
          )}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#6D828B] text-[11px] font-semibold text-white">
            {getInitials(userName)}
          </div>
          {!isCompact ? (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold text-[#342E1E]">{userName}</p>
              <p className="truncate text-[11px] text-[#7C7667]">{userEmail}</p>
            </div>
          ) : null}
        </div>
        <button
          onClick={onLogout}
          disabled={loggingOut}
          title="Sign Out"
          className={cn(
            'mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-medium text-[#6B6454] transition-colors hover:bg-[#F8ECE8] hover:text-[#AE5641]',
            isCompact && 'justify-center px-0'
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!isCompact ? <span>{loggingOut ? 'Signing out…' : 'Sign Out'}</span> : null}
        </button>
      </div>
    </div>
  );
}
