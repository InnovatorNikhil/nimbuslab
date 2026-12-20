/**
 * NimbusLab Central System Configuration
 * ---------------------------------------------------------------------------
 * SINGLE SOURCE OF TRUTH for all infrastructure limits, placement policies,
 * billing rates, OS image catalogue defaults, and initial physical hosts.
 *
 * Never hardcode these values anywhere else in the application.
 */

export type PlacementPolicy = 'BEST_FIT' | 'FIRST_FIT';

export type HostPowerStatus = 'ON' | 'OFF';

export type VmLifecycleStatus = 'RUNNING' | 'STOPPED' | 'TERMINATED';

export type UserRole = 'ADMIN' | 'TENANT';

export const SYSTEM_CONFIG = {
  appName: 'NimbusLab',
  hackathonProblemNumber: 1,
  institution: 'ABES Engineering College',

  infrastructure: {
    physicalHostCount: 4,
    host: {
      physicalCpuCores: 16,
      physicalRamGb: 32,
      cpuOvercommitRatio: 1.5,
      /** Derived strictly from physicalCpuCores * cpuOvercommitRatio = 24 vCPU */
      virtualCpuCapacity: 16 * 1.5,
      ramOvercommitEnabled: false,
      /** RAM overcommit is disabled, so virtual RAM capacity equals physical RAM */
      virtualRamCapacity: 32,
      /** Estimated idle power draw per host (used for consolidation energy savings) */
      idlePowerWatts: 150,
      /** Electricity tariff in INR per kWh for estimated energy cost savings */
      electricityCostPerKwh: 8,
    },
    get totalPhysicalCpuCores(): number {
      return this.physicalHostCount * this.host.physicalCpuCores;
    },
    get totalVirtualCpuCapacity(): number {
      return this.physicalHostCount * this.host.virtualCpuCapacity;
    },
    get totalPhysicalRamGb(): number {
      return this.physicalHostCount * this.host.physicalRamGb;
    },
  },

  placement: {
    defaultPolicy: 'BEST_FIT' as PlacementPolicy,
    alternativePolicy: 'FIRST_FIT' as PlacementPolicy,
    availablePolicies: ['BEST_FIT', 'FIRST_FIT'] as readonly PlacementPolicy[],
    defaultAutoMigrateOnStart: true,
  },

  billing: {
    currencySymbol: '₹',
    currencyCode: 'INR',
    cpuPerVcpuHour: 3,
    ramPerGbHour: 0.5,
    precisionDecimals: 4,
    displayDecimals: 2,
  },

  vmLimits: {
    minCpu: 1,
    maxCpu: 16 * 1.5, // Cannot exceed a single host's virtual CPU capacity (24 vCPU)
    minRamGb: 1,
    maxRamGb: 32, // Cannot exceed a single host's physical RAM capacity (32 GB)
    minNameLength: 2,
    maxNameLength: 64,
  },

  auth: {
    cookieName: 'nimbuslab_session',
    sessionDurationSeconds: 60 * 60 * 24, // 24 hours
    bcryptSaltRounds: 10,
    minPasswordLength: 8,
  },

  autoScaling: {
    defaultCpuThresholdPct: 75,
    minCpuThresholdPct: 10,
    maxCpuThresholdPct: 95,
    defaultCooldownSeconds: 60,
    defaultMaxInstances: 6,
  },

  initialHosts: [
    { hostId: 'host-01', name: 'nimbus-node-01' },
    { hostId: 'host-02', name: 'nimbus-node-02' },
    { hostId: 'host-03', name: 'nimbus-node-03' },
    { hostId: 'host-04', name: 'nimbus-node-04' },
  ] as const,

  initialOsImages: [
    {
      imageId: 'ubuntu-24-04',
      name: 'Ubuntu 24.04 LTS',
      version: '24.04',
      distribution: 'Ubuntu',
      description:
        'Noble Numbat — modern long-term support Linux image ideal for Python, Node.js, Docker labs, and cloud-native workloads.',
      recommendedMinCpu: 2,
      recommendedMinRam: 4,
      status: 'ACTIVE' as const,
    },
    {
      imageId: 'ubuntu-22-04',
      name: 'Ubuntu 22.04 LTS',
      version: '22.04',
      distribution: 'Ubuntu',
      description:
        'Jammy Jellyfish — battle-tested LTS release with broad compatibility for ML frameworks, web stacks, and student projects.',
      recommendedMinCpu: 2,
      recommendedMinRam: 4,
      status: 'ACTIVE' as const,
    },
    {
      imageId: 'debian-12',
      name: 'Debian 12',
      version: '12',
      distribution: 'Debian',
      description:
        'Bookworm — lightweight, ultra-stable Linux base image with minimal memory overhead for databases, APIs, and microservices.',
      recommendedMinCpu: 1,
      recommendedMinRam: 2,
      status: 'ACTIVE' as const,
    },
    {
      imageId: 'rocky-linux-9',
      name: 'Rocky Linux 9',
      version: '9',
      distribution: 'Rocky Linux',
      description:
        'Enterprise RHEL-compatible distribution tailored for systems administration, CI/CD runners, and production simulations.',
      recommendedMinCpu: 2,
      recommendedMinRam: 4,
      status: 'ACTIVE' as const,
    },
  ] as const,
} as const;

export const EVENT_TYPES = [
  'VM_CREATED',
  'VM_STARTED',
  'VM_STOPPED',
  'VM_TERMINATED',
  'VM_MIGRATED',
  'VM_RESTART_REJECTED',
  'VM_CREATION_REJECTED',
  'HOST_POWERED_OFF',
  'HOST_POWERED_ON',
  'PLACEMENT_POLICY_CHANGED',
  'CONSOLIDATION_COMPLETED',
  'AUTO_SCALING_TRIGGERED',
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export const VM_LIFECYCLE_BILLING_EVENTS: readonly EventType[] = [
  'VM_CREATED',
  'VM_STARTED',
  'VM_STOPPED',
  'VM_TERMINATED',
];

export const SETTINGS_KEY = 'GLOBAL';
