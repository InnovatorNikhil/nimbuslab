import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { SYSTEM_CONFIG, type UserRole } from '@/config/systemConfig';
import { connectDB } from '@/lib/db';
import { AppError } from '@/lib/apiResponse';
import { signSessionToken, verifySessionToken } from '@/lib/jwt';
import { UserModel, type IUser } from '@/models/User';
import type { SafeUserDTO } from '@/types';

export interface AuthSession {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  rollNo?: string;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, SYSTEM_CONFIG.auth.bcryptSaltRounds);
}

export async function verifyPassword(plainPassword: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, hash);
}

export function toSafeUserDTO(user: IUser): SafeUserDTO {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    rollNo: user.rollNo,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function setSessionCookie(response: NextResponse, user: IUser): Promise<void> {
  const token = await signSessionToken({
    sub: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    tv: user.tokenVersion,
  });

  response.cookies.set(SYSTEM_CONFIG.auth.cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SYSTEM_CONFIG.auth.sessionDurationSeconds,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SYSTEM_CONFIG.auth.cookieName, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

/**
 * Full server-side session verification against both JWT signature and MongoDB user state.
 * Never relies solely on frontend route protection or unverified claims.
 */
export async function getCurrentSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SYSTEM_CONFIG.auth.cookieName)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  await connectDB();
  const user = await UserModel.findById(payload.sub)
    .select('_id name email role rollNo tokenVersion isActive')
    .lean();

  if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
    return null;
  }

  return {
    userId: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    rollNo: user.rollNo,
  };
}

export async function requireAuth(): Promise<AuthSession> {
  const session = await getCurrentSession();
  if (!session) {
    throw new AppError('Authentication required. Please sign in.', 401, 'UNAUTHORIZED');
  }
  return session;
}

export async function requireAdmin(): Promise<AuthSession> {
  const session = await requireAuth();
  if (session.role !== 'ADMIN') {
    throw new AppError(
      'Administrator privileges are required for this action.',
      403,
      'FORBIDDEN'
    );
  }
  return session;
}

export function assertTenantOrAdmin(session: AuthSession, resourceTenantId: string): void {
  if (session.role === 'ADMIN') return;
  if (session.userId !== resourceTenantId) {
    throw new AppError(
      'You do not have permission to access this tenant resource.',
      403,
      'FORBIDDEN'
    );
  }
}
