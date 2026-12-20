import { handleApiError, jsonOk } from '@/lib/apiResponse';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await requireAuth();
    return jsonOk({
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
        rollNo: session.rollNo,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
