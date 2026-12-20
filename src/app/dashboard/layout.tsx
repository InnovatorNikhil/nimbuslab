import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/lib/auth';
import { AppShell, TENANT_NAV_GROUPS } from '@/components/layout/AppShell';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();
  if (!session) redirect('/login');
  if (session.role === 'ADMIN') redirect('/admin');

  return (
    <AppShell
      role="TENANT"
      userName={session.name}
      userEmail={session.email}
      groups={TENANT_NAV_GROUPS}
    >
      {children}
    </AppShell>
  );
}
