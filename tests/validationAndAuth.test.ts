import { describe, expect, it } from 'vitest';
import {
  createVmSchema,
  registerSchema,
  vmActionSchema,
} from '@/lib/validators';
import { assertTenantOrAdmin, toSafeUserDTO } from '@/lib/auth';
import { AppError } from '@/lib/apiResponse';
import type { IUser } from '@/models/User';

describe('Validation, RBAC & Tenant Isolation', () => {
  it('rejects VM creation requesting more than 24 vCPU or 32 GB RAM', () => {
    const overCpu = createVmSchema.safeParse({
      name: 'huge-cpu',
      cpu: 25,
      ram: 8,
      osImageId: 'ubuntu-24-04',
    });
    expect(overCpu.success).toBe(false);

    const overRam = createVmSchema.safeParse({
      name: 'huge-ram',
      cpu: 4,
      ram: 64,
      osImageId: 'ubuntu-24-04',
    });
    expect(overRam.success).toBe(false);
  });

  it('accepts valid VM creation payload at maximum single-host boundary', () => {
    const valid = createVmSchema.safeParse({
      name: 'max-node-vm',
      cpu: 24,
      ram: 32,
      osImageId: 'ubuntu-24-04',
    });
    expect(valid.success).toBe(true);
  });

  it('validates discriminated PATCH /api/vms/[id] actions including migrate', () => {
    expect(vmActionSchema.safeParse({ action: 'start' }).success).toBe(true);
    expect(vmActionSchema.safeParse({ action: 'stop' }).success).toBe(true);
    expect(vmActionSchema.safeParse({ action: 'terminate' }).success).toBe(true);
    expect(
      vmActionSchema.safeParse({ action: 'migrate', destinationHostId: 'host-02' }).success
    ).toBe(true);
    expect(vmActionSchema.safeParse({ action: 'migrate' }).success).toBe(false);
    expect(vmActionSchema.safeParse({ action: 'delete' }).success).toBe(false);
  });

  it('strips role field on registration to prevent privilege escalation', () => {
    const parsed = registerSchema.parse({
      name: 'Student User',
      email: 'student@abes.ac.in',
      password: 'SecurePassword123',
      role: 'ADMIN', // attacker attempt
    });
    expect('role' in parsed).toBe(false);
  });

  it('blocks a tenant from accessing another tenant resource (IDOR prevention)', () => {
    expect(() =>
      assertTenantOrAdmin(
        {
          userId: 'tenant-A',
          email: 'a@abes.ac.in',
          name: 'A',
          role: 'TENANT',
        },
        'tenant-B'
      )
    ).toThrow(AppError);

    expect(() =>
      assertTenantOrAdmin(
        {
          userId: 'tenant-A',
          email: 'a@abes.ac.in',
          name: 'A',
          role: 'TENANT',
        },
        'tenant-A'
      )
    ).not.toThrow();

    expect(() =>
      assertTenantOrAdmin(
        {
          userId: 'admin-1',
          email: 'admin@nimbuslab.local',
          name: 'Admin',
          role: 'ADMIN',
        },
        'tenant-B'
      )
    ).not.toThrow();
  });

  it('never exposes passwordHash in safe user DTO', () => {
    const fakeUser = {
      _id: { toString: () => 'u123' },
      name: 'Alice',
      email: 'alice@abes.ac.in',
      passwordHash: '$2a$10$SECRET_HASH_SHOULD_NOT_LEAK',
      role: 'TENANT',
      isActive: true,
      createdAt: new Date('2026-12-20T10:00:00Z'),
    } as unknown as IUser;

    const dto = toSafeUserDTO(fakeUser);
    expect('passwordHash' in dto).toBe(false);
    expect(dto.email).toBe('alice@abes.ac.in');
  });
});
