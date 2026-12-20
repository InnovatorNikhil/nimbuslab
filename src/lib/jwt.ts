import { SignJWT, jwtVerify } from 'jose';
import { SYSTEM_CONFIG, type UserRole } from '@/config/systemConfig';

export interface SessionTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  tv: number; // tokenVersion for revocation
}

function getJwtSecretBytes(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET environment variable must be set (minimum 16 characters).');
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionTokenPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
    tv: payload.tv,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SYSTEM_CONFIG.auth.sessionDurationSeconds}s`)
    .sign(getJwtSecretBytes());
}

export async function verifySessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.name !== 'string' ||
      (payload.role !== 'ADMIN' && payload.role !== 'TENANT') ||
      typeof payload.tv !== 'number'
    ) {
      return null;
    }

    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      tv: payload.tv,
    };
  } catch {
    return null;
  }
}
