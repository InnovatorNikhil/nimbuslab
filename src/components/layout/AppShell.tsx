'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/config/systemConfig';
import {
  ADMIN_NAV_GROUPS,
  Sidebar,
  TENANT_NAV_GROUPS,
  type NavGroup,
} from '@/components/layout/Sidebar';
import { DashboardHeader } from '@/components/layout/DashboardHeader';

export { ADMIN_NAV_GROUPS, TENANT_NAV_GROUPS };

export function AppShell({
  role,
  userName,
  userEmail,
  groups,
  children,
}: {
  role: UserRole;
  userName: string;
  userEmail: string;
  groups: NavGroup[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) throw new Error('Logout failed');
      toast.success('Signed out of NimbusLab');
      router.push('/login');
      router.refresh();
    } catch {
      toast.error('Failed to sign out.');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F5F5F2]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:flex-col border-r border-[#ECEAE4] transition-all duration-200 z-40',
          collapsed ? 'lg:w-[76px]' : 'lg:w-[252px]'
        )}
      >
        <Sidebar
          role={role}
          userName={userName}
          userEmail={userEmail}
          groups={groups}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          onLogout={handleLogout}
          loggingOut={loggingOut}
        />
      </aside>

      {/* Mobile Slide Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#342E1E]/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative flex w-[264px] max-w-[82vw] flex-col shadow-elevated">
            <Sidebar
              role={role}
              userName={userName}
              userEmail={userEmail}
              groups={groups}
              collapsed={false}
              mobile
              onNavigate={() => setMobileOpen(false)}
              onLogout={handleLogout}
              loggingOut={loggingOut}
            />
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div
        className={cn(
          'flex flex-1 flex-col min-w-0 transition-all duration-200',
          collapsed ? 'lg:pl-[76px]' : 'lg:pl-[252px]'
        )}
      >
        <DashboardHeader
          role={role}
          userName={userName}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
