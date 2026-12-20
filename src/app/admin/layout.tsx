import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/lib/auth';
import { ADMIN_NAV_GROUPS, AppShell } from '@/components/layout/AppShell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();
  if (!session) redirect('/login');
  if (session.role !== 'ADMIN') redirect('/dashboard');

  return (
    <AppShell
      role="ADMIN"
      userName={session.name}
      userEmail={session.email}
      groups={ADMIN_NAV_GROUPS}
    >
      {children}
    </AppShell>
  );
}
