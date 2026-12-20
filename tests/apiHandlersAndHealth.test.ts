import { afterEach, describe, expect, it } from 'vitest';
import { ZodError, z } from 'zod';
import { GET as getRootHealth } from '@/app/health/route';
import { GET as getApiHealth } from '@/app/api/health/route';
import { AppError, handleApiError } from '@/lib/apiResponse';
import { SYSTEM_CONFIG } from '@/config/systemConfig';
import { buildHostSummary, toHostDTO } from '@/services/hostService';
import type { IHost } from '@/models/Host';

const ORIG_ROLL = process.env.STUDENT_ROLL_NUMBER;
const ORIG_SHA = process.env.VERCEL_GIT_COMMIT_SHA;
const ORIG_MONGO = process.env.MONGODB_URI;

describe('Health Endpoints & API Error Envelope', () => {
  afterEach(() => {
    if (ORIG_ROLL === undefined) delete process.env.STUDENT_ROLL_NUMBER;
    else process.env.STUDENT_ROLL_NUMBER = ORIG_ROLL;

    if (ORIG_SHA === undefined) delete process.env.VERCEL_GIT_COMMIT_SHA;
    else process.env.VERCEL_GIT_COMMIT_SHA = ORIG_SHA;

    if (ORIG_MONGO === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = ORIG_MONGO;
  });

  it('GET /health returns exact required JSON schema { roll_no, problem: 1, commit }', async () => {
    process.env.STUDENT_ROLL_NUMBER = '2200320100042';
    process.env.VERCEL_GIT_COMMIT_SHA = 'abc123def456';

    const res = await getRootHealth();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Object.keys(json).sort()).toEqual(['commit', 'problem', 'roll_no']);
    expect(json).toEqual({
      roll_no: '2200320100042',
      problem: 1,
      commit: 'abc123def456',
    });
  });

  it('GET /api/health reports unconfigured DB gracefully when MONGODB_URI is absent', async () => {
    delete process.env.MONGODB_URI;
    process.env.STUDENT_ROLL_NUMBER = '2200320100042';

    const res = await getApiHealth();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.database).toBe('unconfigured');
    expect(json.problem).toBe(1);
    expect(json.status).toBe('ok');
  });

  it('handleApiError maps AppError, ZodError, and Mongo 11000 to correct HTTP codes', async () => {
    const appRes = handleApiError(new AppError('Forbidden resource', 403, 'FORBIDDEN'));
    expect(appRes.status).toBe(403);
    expect((await appRes.json()).error.code).toBe('FORBIDDEN');

    let zodErr: ZodError | null = null;
    try {
      z.object({ cpu: z.number().max(24) }).parse({ cpu: 99 });
    } catch (e) {
      zodErr = e as ZodError;
    }
    const zodRes = handleApiError(zodErr);
    expect(zodRes.status).toBe(400);
    expect((await zodRes.json()).error.code).toBe('VALIDATION_ERROR');

    const dupRes = handleApiError({ code: 11000, message: 'E11000 duplicate key' });
    expect(dupRes.status).toBe(409);
    expect((await dupRes.json()).error.code).toBe('CONFLICT');
  });

  it('handleApiError treats malformed JSON SyntaxError as 400 (QA regression check)', async () => {
    const syntaxErr = new SyntaxError('Unexpected token in JSON');
    const res = handleApiError(syntaxErr);
    // Expected 400 Bad Request, currently flagged in audit if returning 500
    expect(res.status).toBe(400);
  });
});

describe('Central Config & Host Summary Calculations', () => {
  it('enforces exact Hackathon Problem 1 infrastructure constants', () => {
    expect(SYSTEM_CONFIG.infrastructure.physicalHostCount).toBe(4);
    expect(SYSTEM_CONFIG.infrastructure.host.physicalCpuCores).toBe(16);
    expect(SYSTEM_CONFIG.infrastructure.host.cpuOvercommitRatio).toBe(1.5);
    expect(SYSTEM_CONFIG.infrastructure.host.virtualCpuCapacity).toBe(24);
    expect(SYSTEM_CONFIG.infrastructure.host.physicalRamGb).toBe(32);
    expect(SYSTEM_CONFIG.infrastructure.host.ramOvercommitEnabled).toBe(false);
    expect(SYSTEM_CONFIG.infrastructure.totalVirtualCpuCapacity).toBe(96);
    expect(SYSTEM_CONFIG.infrastructure.totalPhysicalRamGb).toBe(128);
    expect(SYSTEM_CONFIG.billing.cpuPerVcpuHour).toBe(3);
    expect(SYSTEM_CONFIG.billing.ramPerGbHour).toBe(0.5);
    expect(SYSTEM_CONFIG.placement.defaultPolicy).toBe('BEST_FIT');
    expect(SYSTEM_CONFIG.initialOsImages.length).toBeGreaterThanOrEqual(4);
  });

  it('calculates host available capacity, utilisation %, and aggregate cluster summary accurately', () => {
    const now = new Date('2026-12-20T12:00:00Z');
    const hostDocs = [
      { hostId: 'host-01', name: 'n1', physicalCpuCores: 16, cpuOvercommitRatio: 1.5, virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 12, allocatedRam: 16, powerStatus: 'ON', createdAt: now, updatedAt: now },
      { hostId: 'host-02', name: 'n2', physicalCpuCores: 16, cpuOvercommitRatio: 1.5, virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 6, allocatedRam: 8, powerStatus: 'ON', createdAt: now, updatedAt: now },
      { hostId: 'host-03', name: 'n3', physicalCpuCores: 16, cpuOvercommitRatio: 1.5, virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 0, allocatedRam: 0, powerStatus: 'ON', createdAt: now, updatedAt: now },
      { hostId: 'host-04', name: 'n4', physicalCpuCores: 16, cpuOvercommitRatio: 1.5, virtualCpuCapacity: 24, physicalRamGb: 32, allocatedCpu: 0, allocatedRam: 0, powerStatus: 'OFF', createdAt: now, updatedAt: now },
    ] as unknown as IHost[];

    const dtos = hostDocs.map((h) => toHostDTO(h, h.allocatedCpu > 0 ? 1 : 0));
    expect(dtos[0].availableCpu).toBe(12);
    expect(dtos[0].availableRam).toBe(16);
    expect(dtos[0].cpuUtilisationPct).toBe(50);
    expect(dtos[0].ramUtilisationPct).toBe(50);

    const summary = buildHostSummary(dtos);
    expect(summary.totalHosts).toBe(4);
    expect(summary.activeHosts).toBe(3);
    expect(summary.poweredOffHosts).toBe(1);
    expect(summary.totalVirtualCpu).toBe(96);
    expect(summary.usedVirtualCpu).toBe(18);
    expect(summary.availableVirtualCpu).toBe(78);
    expect(summary.totalRamGb).toBe(128);
    expect(summary.usedRamGb).toBe(24);
    expect(summary.availableRamGb).toBe(104);
  });
});
