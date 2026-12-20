import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { AppError, handleApiError, jsonOk } from '@/lib/apiResponse';
import { hashPassword, setSessionCookie, toSafeUserDTO } from '@/lib/auth';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit';
import { ensureDefaultsSeeded } from '@/lib/seedDefaults';
import { registerSchema } from '@/lib/validators';
import { UserModel } from '@/models/User';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterSeconds);
    }

    const body = await req.json();
    const parsed = registerSchema.parse(body);

    await connectDB();
    await ensureDefaultsSeeded();

    const existing = await UserModel.findOne({ email: parsed.email }).lean();
    if (existing) {
      throw new AppError(
        'An account with this email address already exists.',
        409,
        'EMAIL_EXISTS'
      );
    }

    const passwordHash = await hashPassword(parsed.password);
    // Always force role = 'TENANT' on public registration to prevent privilege escalation
    const user = await UserModel.create({
      name: parsed.name,
      email: parsed.email,
      passwordHash,
      role: 'TENANT',
      rollNo: parsed.rollNo,
      isActive: true,
      tokenVersion: 0,
    });

    const response = jsonOk({ user: toSafeUserDTO(user) }, 201);
    await setSessionCookie(response, user);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
