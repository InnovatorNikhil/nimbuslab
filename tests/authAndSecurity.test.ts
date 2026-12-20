import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NextResponse } from 'next/server';
import {
  assertTenantOrAdmin,
  clearSessionCookie,
  hashPassword,
  setSessionCookie,
  toSafeUserDTO,
  verifyPassword,
} from '@/lib/auth';
import { signSessionToken, verifySessionToken } from '@/lib/jwt';
import { SYSTEM_CONFIG } from '@/config/systemConfig';
import type { IUser } from '@/models/User';

const ORIGINAL_SECRET = process.env.JWT_SECRET;

describe('Security & Authentication Suite', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters-for-hs256';
  });

  afterEach(() => {
    if (ORIGINAL_SECRET === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = ORIGINAL_SECRET;
    }
  });

  it('hashes passwords with bcrypt (not plaintext) and verifies correctly', async () => {
    const plain = 'Sup3rSecret!2026';
    const hash = await hashPassword(plain);

    expect(hash).not.toBe(plain);
    expect(hash.startsWith('$2a$') || hash.startsWith('$2b$')).toBe(true);
    expect(await verifyPassword(plain, hash)).toBe(true);
    expect(await verifyPassword('WrongPassword', hash)).toBe(false);
  });

  it('signs and verifies valid HS256 JWT tokens', async () => {
    const token = await signSessionToken({
      sub: '507f1f77bcf86cd799439011',
      email: 'student@abes.ac.in',
      name: 'Student One',
      role: 'TENANT',
      tv: 0,
    });

    const verified = await verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.sub).toBe('507f1f77bcf86cd799439011');
    expect(verified?.role).toBe('TENANT');
    expect(verified?.tv).toBe(0);
  });

  it('rejects tampered JWT tokens', async () => {
    const token = await signSessionToken({
      sub: '507f1f77bcf86cd799439011',
      email: 'student@abes.ac.in',
      name: 'Student One',
      role: 'TENANT',
      tv: 0,
    });

    const parts = token.split('.');
    // Flip a character in the signature
    const sig = parts[2];
    const tampered = `${parts[0]}.${parts[1]}.${sig.slice(0, -1)}${sig.endsWith('a') ? 'b' : 'a'}`;
    expect(await verifySessionToken(tampered)).toBeNull();
  });

  it('rejects JWT signed with a different secret', async () => {
    const token = await signSessionToken({
      sub: '507f1f77bcf86cd799439011',
      email: 'admin@nimbuslab.local',
      name: 'Admin',
      role: 'ADMIN',
      tv: 0,
    });

    process.env.JWT_SECRET = 'completely-different-secret-key-987654321';
    expect(await verifySessionToken(token)).toBeNull();
  });

  it('throws clear error when JWT_SECRET is missing or too short', async () => {
    delete process.env.JWT_SECRET;
    await expect(
      signSessionToken({
        sub: 'u1',
        email: 'a@b.com',
        name: 'A',
        role: 'TENANT',
        tv: 0,
      })
    ).rejects.toThrow(/JWT_SECRET/);

    process.env.JWT_SECRET = 'short';
    await expect(
      signSessionToken({
        sub: 'u1',
        email: 'a@b.com',
        name: 'A',
        role: 'TENANT',
        tv: 0,
      })
    ).rejects.toThrow(/JWT_SECRET/);
  });

  it('sets HttpOnly, SameSite=Lax cookie on login and clears it on logout', async () => {
    const mockUser = {
      _id: { toString: () => '507f1f77bcf86cd799439011' },
      name: 'Alice',
      email: 'alice@abes.ac.in',
      passwordHash: '$2a$10$secret',
      role: 'TENANT',
      tokenVersion: 1,
      isActive: true,
      createdAt: new Date('2026-12-20T10:00:00Z'),
    } as unknown as IUser;

    const loginRes = NextResponse.json({ ok: true });
    await setSessionCookie(loginRes, mockUser);
    const setCookie = loginRes.cookies.get(SYSTEM_CONFIG.auth.cookieName);
    expect(setCookie?.value).toBeTruthy();
    expect(setCookie?.httpOnly).toBe(true);
    expect(setCookie?.sameSite).toBe('lax');
    expect(setCookie?.path).toBe('/');
    expect(setCookie?.maxAge).toBe(SYSTEM_CONFIG.auth.sessionDurationSeconds);

    const logoutRes = NextResponse.json({ ok: true });
    clearSessionCookie(logoutRes);
    const cleared = logoutRes.cookies.get(SYSTEM_CONFIG.auth.cookieName);
    expect(cleared?.value).toBe('');
    expect(cleared?.maxAge).toBe(0);
  });

  it('strips passwordHash and enforces IDOR tenant isolation', () => {
    const user = {
      _id: { toString: () => 'tenant-1' },
      name: 'Tenant One',
      email: 't1@abes.ac.in',
      passwordHash: 'SUPER_SECRET_HASH',
      role: 'TENANT',
      isActive: true,
      createdAt: new Date(),
    } as unknown as IUser;

    const dto = toSafeUserDTO(user);
    expect(dto).not.toHaveProperty('passwordHash');
    expect(dto).not.toHaveProperty('tokenVersion');

    expect(() =>
      assertTenantOrAdmin(
        { userId: 'tenant-1', email: 't1@abes.ac.in', name: 'T1', role: 'TENANT' },
        'tenant-2'
      )
    ).toThrow();
  });
});
