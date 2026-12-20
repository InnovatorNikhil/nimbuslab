import { jsonOk } from '@/lib/apiResponse';
import { clearSessionCookie } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const response = jsonOk({ message: 'Signed out successfully.' });
  clearSessionCookie(response);
  return response;
}
