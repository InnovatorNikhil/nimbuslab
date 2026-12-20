import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { AppError, handleApiError, jsonOk } from '@/lib/apiResponse';
import { setSessionCookie, toSafeUserDTO, verifyPassword } from '@/lib/auth';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';
import { ensureDefaultsSeeded } from '@/lib/seedDefaults';
import { loginSchema } from '@/lib/validators';
import { UserModel } from '@/models/User';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.parse(body);

    const ip = getClientIp(req);
    const limit = checkRateLimit(`login:${ip}:${parsed.email}`, 15, 15 * 60 * 1000);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterSeconds);
    }

    await connectDB();
    await ensureDefaultsSeeded();

    const user = await UserModel.findOne({ email: parsed.email }).select('+passwordHash');
    if (!user || !user.isActive) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const response = jsonOk({ user: toSafeUserDTO(user) }, 200);
    await setSessionCookie(response, user);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
