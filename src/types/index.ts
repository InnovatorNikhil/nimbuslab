import type {
  EventType,
  HostPowerStatus,
  PlacementPolicy,
  UserRole,
  VmLifecycleStatus,
} from '@/config/systemConfig';

export interface SafeUserDTO {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  rollNo?: string;
  isActive: boolean;
  createdAt: string;
}

export interface HostDTO {
  hostId: string;
  name: string;
  physicalCpuCores: number;
  cpuOvercommitRatio: number;
  virtualCpuCapacity: number;
  physicalRamGb: number;
  allocatedCpu: number;
  allocatedRam: number;
  availableCpu: number;
  availableRam: number;
  cpuUtilisationPct: number;
  ramUtilisationPct: number;
  powerStatus: HostPowerStatus;
  runningVmCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface HostSummaryDTO {
  totalHosts: number;
  activeHosts: number;
  poweredOffHosts: number;
  totalPhysicalCpu: number;
  totalVirtualCpu: number;
  usedVirtualCpu: number;
  availableVirtualCpu: number;
  cpuUtilisationPct: number;
  totalRamGb: number;
  usedRamGb: number;
  availableRamGb: number;
  ramUtilisationPct: number;
}

export interface OSImageDTO {
  imageId: string;
  name: string;
  version: string;
  distribution: string;
  description: string;
  recommendedMinCpu: number;
  recommendedMinRam: number;
  status: 'ACTIVE' | 'DEPRECATED';
}

export interface VirtualMachineDTO {
  vmId: string;
  name: string;
  tenantId: string;
  tenantName?: string;
  tenantEmail?: string;
  hostId: string;
  osImageId: string;
  osImageName: string;
  cpu: number;
  ram: number;
  status: VmLifecycleStatus;
  placementPolicyUsed: PlacementPolicy;
  placementReason: string;
  autoScalingGroupId?: string | null;
  lastStartedAt: string | null;
  lastStoppedAt: string | null;
  terminatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EventDTO {
  eventId: string;
  eventType: EventType;
  tenantId: string | null;
  tenantName?: string | null;
  vmId: string | null;
  sourceHostId: string | null;
  destinationHostId: string | null;
  actorId: string | null;
  actorEmail: string;
  actorRole: 'ADMIN' | 'TENANT' | 'SYSTEM';
  message: string;
  metadata: Record<string, unknown>;
  timestamp: string;
}

export interface BillingIntervalDTO {
  startEventId: string;
  endEventId: string | null;
  vmId: string;
  vmName: string;
  startedAt: string;
  endedAt: string;
  isOpen: boolean;
  durationHours: number;
  cpuAllocated: number;
  ramAllocated: number;
  cpuRate: number;
  ramRate: number;
  cpuCharge: number;
  ramCharge: number;
  totalCharge: number;
}

export interface VmBillingDTO {
  vmId: string;
  vmName: string;
  status: VmLifecycleStatus;
  cpu: number;
  ram: number;
  runningHours: number;
  cpuCharge: number;
  ramCharge: number;
  totalCharge: number;
  intervals: BillingIntervalDTO[];
}

export interface TenantBillingDTO {
  tenantId: string;
  tenantName: string;
  tenantEmail: string;
  currencySymbol: string;
  cpuRate: number;
  ramRate: number;
  runningHours: number;
  cpuCharge: number;
  ramCharge: number;
  totalAmount: number;
  perVm: VmBillingDTO[];
  history: BillingIntervalDTO[];
  calculatedAt: string;
}

export interface SystemSettingsDTO {
  placementPolicy: PlacementPolicy;
  autoMigrateOnStart: boolean;
  cpuCostPerVcpuHour: number;
  ramCostPerGbHour: number;
  updatedAt: string;
}

export interface TenantDirectoryItemDTO extends SafeUserDTO {
  totalVms: number;
  runningVms: number;
  stoppedVms: number;
  terminatedVms: number;
  allocatedCpu: number;
  allocatedRam: number;
  totalBill: number;
}

export interface AutoScalingGroupDTO {
  groupId: string;
  name: string;
  ownerId: string;
  ownerEmail?: string;
  osImageId: string;
  osImageName?: string;
  cpuPerInstance: number;
  ramPerInstance: number;
  cpuThresholdPct: number;
  minInstances: number;
  maxInstances: number;
  cooldownSeconds: number;
  status: 'ACTIVE' | 'PAUSED';
  currentInstanceCount: number;
  lastTriggeredAt: string | null;
  lastEvaluatedAt: string | null;
  createdAt: string;
}

export interface ConsolidationPlanMove {
  vmId: string;
  vmName: string;
  cpu: number;
  ram: number;
  sourceHostId: string;
  destinationHostId: string;
}

export interface ConsolidationResultDTO {
  dryRun: boolean;
  plannedMoves: ConsolidationPlanMove[];
  executedMoves: ConsolidationPlanMove[];
  failedMoves: Array<ConsolidationPlanMove & { reason: string }>;
  hostsToPowerOff: string[];
  hostsPoweredOff: string[];
  estimatedWattsSaved: number;
  estimatedKwhPerDaySaved: number;
  estimatedInrPerDaySaved: number;
  message: string;
}

export interface UtilisationSnapshotDTO {
  hostId: string;
  allocatedCpu: number;
  virtualCpuCapacity: number;
  cpuUtilisationPct: number;
  allocatedRam: number;
  physicalRamGb: number;
  ramUtilisationPct: number;
  runningVmCount: number;
  powerStatus: HostPowerStatus;
  source: 'OPERATION' | 'MANUAL' | 'CRON';
  timestamp: string;
}

export interface AiRecommendationDTO {
  osImageId: string;
  osImageName: string;
  cpu: number;
  ram: number;
  estimatedHourlyCost: number;
  rationale: string;
  workloadCategory: string;
  provider: 'RULE_BASED' | 'LLM';
}
