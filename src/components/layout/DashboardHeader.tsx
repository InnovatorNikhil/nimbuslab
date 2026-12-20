'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, Menu, Search } from 'lucide-react';
import type { UserRole } from '@/config/systemConfig';
import type { EventDTO } from '@/types';
import { LocalTime } from '@/components/shared/LocalTime';

function getGreeting(role: UserRole, userName: string): string {
  const hour = new Date().getHours();
  const timeWord = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const displayName = role === 'ADMIN' ? 'Administrator' : userName.split(' ')[0] || 'Student';
  return `${timeWord}, ${displayName}`;
}

export function DashboardHeader({
  role,
  userName,
  onOpenMobileMenu,
}: {
  role: UserRole;
  userName: string;
  onOpenMobileMenu: () => void;
}) {
  const router = useRouter();
  const [dateLabel, setDateLabel] = useState('');
  const [greeting, setGreeting] = useState('');
  const [search, setSearch] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<EventDTO[]>([]);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setGreeting(getGreeting(role, userName));
    setDateLabel(
      new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date())
    );
  }, [role, userName]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggleNotifications = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      try {
        const res = await fetch('/api/events?limit=5', { cache: 'no-store' });
        const data = await res.json();
        if (res.ok && Array.isArray(data.events)) {
          setNotifications(data.events);
        }
      } catch {
        // Silent fallback
      }
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    const target = role === 'ADMIN' ? `/admin/vms?q=${encodeURIComponent(q)}` : `/dashboard/vms?q=${encodeURIComponent(q)}`;
    router.push(target);
  };

  const initials = userName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'NL';

  return (
    <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between gap-4 border-b border-[#ECEAE4] bg-[#F5F5F2]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="rounded-xl border border-[#E7E5DF] bg-white p-2 text-[#342E1E] lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold text-[#342E1E]" suppressHydrationWarning>
            {greeting || 'Welcome to NimbusLab'}
          </p>
          <p className="truncate text-[11.5px] text-[#7C7667]" suppressHydrationWarning>
            {dateLabel || 'Cloud Infrastructure Management'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <form onSubmit={handleSearch} className="hidden md:flex relative w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#989386]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search VMs, hosts…"
            className="h-9 w-full rounded-xl border border-[#E7E5DF] bg-white pl-9 pr-3 text-[12.5px] text-[#342E1E] placeholder:text-[#989386] focus:border-[#6D828B] focus:outline-none focus:ring-2 focus:ring-[#6D828B]/15"
          />
        </form>

        {/* Notification Bell */}
        <div className="relative" ref={popoverRef}>
          <button
            onClick={toggleNotifications}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7E5DF] bg-white text-[#5C5546] transition-colors hover:bg-[#FAF9F6] hover:text-[#342E1E]"
            aria-label="Recent notifications"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#AE5641]" />
          </button>

          {notifOpen ? (
            <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-[#E7E5DF] bg-white shadow-elevated">
              <div className="flex items-center justify-between border-b border-[#F0EEE8] px-4 py-3">
                <p className="text-[13px] font-semibold text-[#342E1E]">Recent Activity</p>
                <Link
                  href={role === 'ADMIN' ? '/admin/events' : '/dashboard/activity'}
                  onClick={() => setNotifOpen(false)}
                  className="text-[11px] font-medium text-[#6D828B] hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#F4F2EC]">
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-center text-[12px] text-[#7C7667]">
                    No recent notifications.
                  </p>
                ) : (
                  notifications.map((evt) => (
                    <div key={evt.eventId} className="px-4 py-3 hover:bg-[#FAFAF7]">
                      <p className="text-[11px] font-semibold text-[#6D828B]">{evt.eventType}</p>
                      <p className="mt-0.5 text-[12px] text-[#4A4331] line-clamp-2">{evt.message}</p>
                      <p className="mt-1 text-[10.5px] text-[#8E8879]">
                        <LocalTime value={evt.timestamp} short />
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Profile Avatar Chip */}
        <Link
          href={role === 'ADMIN' ? '/admin/settings' : '/dashboard/settings'}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#342E1E] text-[11.5px] font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
          title={userName}
        >
          {initials}
        </Link>
      </div>
    </header>
  );
}
