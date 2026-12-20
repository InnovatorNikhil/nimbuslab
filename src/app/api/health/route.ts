import { NextResponse } from 'next/server';
import { SYSTEM_CONFIG } from '@/config/systemConfig';
import { connectDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.BUILD_GIT_COMMIT_SHA ||
    'unavailable';

  let dbStatus: 'connected' | 'unconfigured' | 'error' = 'unconfigured';
  if (process.env.MONGODB_URI) {
    try {
      await connectDB();
      dbStatus = 'connected';
    } catch {
      dbStatus = 'error';
    }
  }

  return NextResponse.json(
    {
      status: dbStatus === 'error' ? 'degraded' : 'ok',
      roll_no: process.env.STUDENT_ROLL_NUMBER || 'YOUR_ROLL_NUMBER',
      problem: SYSTEM_CONFIG.hackathonProblemNumber,
      commit,
      database: dbStatus,
      timestamp: new Date().toISOString(),
    },
    { status: dbStatus === 'error' ? 503 : 200 }
  );
}
