import { NextRequest } from 'next/server';
import { AppError, handleApiError, jsonOk } from '@/lib/apiResponse';
import { getCurrentSession } from '@/lib/auth';
import { captureUtilisationSnapshots } from '@/services/snapshotService';

export const dynamic = 'force-dynamic';

/**
 * Supports either an authenticated ADMIN trigger or a Vercel Cron bearer secret.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET?.trim();
    const isCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

    if (!isCron) {
      const session = await getCurrentSession();
      if (!session) {
        throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
      }
      if (session.role !== 'ADMIN') {
        throw new AppError('Admin role required.', 403, 'FORBIDDEN');
      }
    }

    const snapshots = await captureUtilisationSnapshots(isCron ? 'CRON' : 'MANUAL');
    return jsonOk({ snapshots, count: snapshots.length }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
