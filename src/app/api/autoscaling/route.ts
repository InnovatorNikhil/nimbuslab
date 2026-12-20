import { NextRequest } from 'next/server';
import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAuth } from '@/lib/auth';
import { createAutoScalingGroupSchema } from '@/lib/validators';
import {
  createAutoScalingGroup,
  listAutoScalingGroups,
} from '@/services/autoScalingService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await requireAuth();
    const groups = await listAutoScalingGroups(session);
    return jsonOk({ groups });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const body = await req.json();
    const parsed = createAutoScalingGroupSchema.parse(body);
    const group = await createAutoScalingGroup(parsed, session);
    return jsonOk({ group }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
