import { z } from 'zod';
import { EVENT_TYPES, SYSTEM_CONFIG } from '@/config/systemConfig';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Please provide a valid email address'),
  password: z
    .string()
    .min(
      SYSTEM_CONFIG.auth.minPasswordLength,
      `Password must be at least ${SYSTEM_CONFIG.auth.minPasswordLength} characters`
    )
    .max(128),
  rollNo: z.string().trim().max(40).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please provide a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(
      SYSTEM_CONFIG.auth.minPasswordLength,
      `New password must be at least ${SYSTEM_CONFIG.auth.minPasswordLength} characters`
    )
    .max(128),
});

export const createVmSchema = z.object({
  name: z
    .string()
    .trim()
    .min(SYSTEM_CONFIG.vmLimits.minNameLength, 'VM name must be at least 2 characters')
    .max(SYSTEM_CONFIG.vmLimits.maxNameLength, 'VM name must be at most 64 characters')
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/, 'Use letters, numbers, hyphens, dots, or underscores'),
  cpu: z
    .number()
    .int('vCPU must be a whole number')
    .min(SYSTEM_CONFIG.vmLimits.minCpu, `Minimum vCPU is ${SYSTEM_CONFIG.vmLimits.minCpu}`)
    .max(
      SYSTEM_CONFIG.vmLimits.maxCpu,
      `Maximum vCPU per VM cannot exceed host capacity (${SYSTEM_CONFIG.vmLimits.maxCpu} vCPU)`
    ),
  ram: z
    .number()
    .int('RAM must be a whole number (GB)')
    .min(SYSTEM_CONFIG.vmLimits.minRamGb, `Minimum RAM is ${SYSTEM_CONFIG.vmLimits.minRamGb} GB`)
    .max(
      SYSTEM_CONFIG.vmLimits.maxRamGb,
      `Maximum RAM per VM cannot exceed host capacity (${SYSTEM_CONFIG.vmLimits.maxRamGb} GB)`
    ),
  osImageId: z.string().trim().min(1, 'Operating system image is required'),
});

export const vmActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start') }),
  z.object({ action: z.literal('stop') }),
  z.object({ action: z.literal('terminate') }),
  z.object({
    action: z.literal('migrate'),
    destinationHostId: z.string().trim().min(1, 'Destination host is required'),
  }),
]);

export const updateHostPowerSchema = z.object({
  powerStatus: z.enum(['ON', 'OFF']),
});

export const updateSettingsSchema = z.object({
  placementPolicy: z.enum(['BEST_FIT', 'FIRST_FIT']).optional(),
  autoMigrateOnStart: z.boolean().optional(),
});

export const consolidationSchema = z.object({
  dryRun: z.boolean().default(true),
});

export const createAutoScalingGroupSchema = z.object({
  name: z.string().trim().min(2).max(64),
  osImageId: z.string().trim().min(1),
  cpuPerInstance: z.number().int().min(1).max(SYSTEM_CONFIG.vmLimits.maxCpu),
  ramPerInstance: z.number().int().min(1).max(SYSTEM_CONFIG.vmLimits.maxRamGb),
  cpuThresholdPct: z
    .number()
    .min(SYSTEM_CONFIG.autoScaling.minCpuThresholdPct)
    .max(SYSTEM_CONFIG.autoScaling.maxCpuThresholdPct),
  minInstances: z.number().int().min(1).max(10).default(1),
  maxInstances: z.number().int().min(1).max(20),
  cooldownSeconds: z.number().int().min(10).max(3600).default(60),
});

export const aiRecommendSchema = z.object({
  prompt: z.string().trim().min(5, 'Describe your workload (at least 5 characters)').max(600),
});

export const eventFilterSchema = z.object({
  eventType: z.enum(EVENT_TYPES).optional(),
  vmId: z.string().trim().optional(),
  hostId: z.string().trim().optional(),
  tenantId: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
