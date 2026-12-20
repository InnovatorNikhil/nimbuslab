import { NextRequest } from 'next/server';
import { AppError, handleApiError, jsonOk } from '@/lib/apiResponse';
import { hashPassword, requireAuth, setSessionCookie, verifyPassword } from '@/lib/auth';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';
import { connectDB } from '@/lib/db';
import { changePasswordSchema } from '@/lib/validators';
import { UserModel } from '@/models/User';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireAuth();
    const ip = getClientIp(req);
    const limit = checkRateLimit(`password:${session.userId}:${ip}`, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterSeconds);
    }
    const body = await req.json();
    const parsed = changePasswordSchema.parse(body);

    await connectDB();
    const user = await UserModel.findById(session.userId).select('+passwordHash');
    if (!user) {
      throw new AppError('Account not found.', 404, 'USER_NOT_FOUND');
    }

    const ok = await verifyPassword(parsed.currentPassword, user.passwordHash);
    if (!ok) {
      throw new AppError('Current password is incorrect.', 401, 'INVALID_CURRENT_PASSWORD');
    }

    user.passwordHash = await hashPassword(parsed.newPassword);
    user.tokenVersion += 1; // Revoke old tokens
    await user.save();

    const response = jsonOk({ message: 'Password updated successfully.' });
    await setSessionCookie(response, user);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
