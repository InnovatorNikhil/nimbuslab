import { NextResponse } from 'next/server';
import { SYSTEM_CONFIG } from '@/config/systemConfig';

export const dynamic = 'force-dynamic';

function getCommitHash(): string {
  return (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.BUILD_GIT_COMMIT_SHA ||
    'unavailable'
  );
}

/**
 * Required Cloud Hackathon 2026 Problem 1 Health Endpoint.
 * Returns exact JSON structure: { roll_no, problem: 1, commit }
 */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    {
      roll_no: process.env.STUDENT_ROLL_NUMBER || 'YOUR_ROLL_NUMBER',
      problem: SYSTEM_CONFIG.hackathonProblemNumber,
      commit: getCommitHash(),
    },
    { status: 200 }
  );
}
