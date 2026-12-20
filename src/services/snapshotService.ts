import { connectDB } from '@/lib/db';
import { safePercentage } from '@/lib/utils';
import { HostModel } from '@/models/Host';
import { UtilisationSnapshotModel } from '@/models/UtilisationSnapshot';
import { VirtualMachineModel } from '@/models/VirtualMachine';
import type { UtilisationSnapshotDTO } from '@/types';

export async function captureUtilisationSnapshots(
  source: 'OPERATION' | 'MANUAL' | 'CRON' = 'OPERATION'
): Promise<UtilisationSnapshotDTO[]> {
  await connectDB();

  const [hosts, counts] = await Promise.all([
    HostModel.find().sort({ hostId: 1 }).lean(),
    VirtualMachineModel.aggregate<{ _id: string; count: number }>([
      { $match: { status: 'RUNNING' } },
      { $group: { _id: '$hostId', count: { $sum: 1 } } },
    ]),
  ]);

  if (hosts.length === 0) return [];

  const countMap = new Map(counts.map((c) => [c._id, c.count]));
  const timestamp = new Date();

  const docs = hosts.map((host) => ({
    hostId: host.hostId,
    allocatedCpu: host.allocatedCpu,
    virtualCpuCapacity: host.virtualCpuCapacity,
    cpuUtilisationPct: safePercentage(host.allocatedCpu, host.virtualCpuCapacity),
    allocatedRam: host.allocatedRam,
    physicalRamGb: host.physicalRamGb,
    ramUtilisationPct: safePercentage(host.allocatedRam, host.physicalRamGb),
    runningVmCount: countMap.get(host.hostId) ?? 0,
    powerStatus: host.powerStatus,
    source,
    timestamp,
  }));

  await UtilisationSnapshotModel.insertMany(docs);

  return docs.map((d) => ({
    ...d,
    timestamp: d.timestamp.toISOString(),
  }));
}

export async function getUtilisationHeatmap(limitPerHost = 24): Promise<{
  hosts: string[];
  snapshots: UtilisationSnapshotDTO[];
  matrix: Array<{
    hostId: string;
    points: Array<{
      timestamp: string;
      cpuUtilisationPct: number;
      ramUtilisationPct: number;
      runningVmCount: number;
      powerStatus: 'ON' | 'OFF';
    }>;
  }>;
}> {
  await connectDB();

  const hostDocs = await HostModel.find().sort({ hostId: 1 }).select('hostId').lean();
  const hostIds = hostDocs.map((h) => h.hostId);

  const rawSnapshots = await UtilisationSnapshotModel.find({
    hostId: { $in: hostIds },
  })
    .sort({ timestamp: -1 })
    .limit(hostIds.length * Math.min(48, Math.max(1, limitPerHost)))
    .lean();

  const byHost = new Map<string, typeof rawSnapshots>();
  for (const snap of rawSnapshots) {
    const list = byHost.get(snap.hostId) ?? [];
    if (list.length < limitPerHost) {
      list.push(snap);
    }
    byHost.set(snap.hostId, list);
  }

  const matrix = hostIds.map((hostId) => {
    const pts = (byHost.get(hostId) ?? []).slice().reverse();
    return {
      hostId,
      points: pts.map((p) => ({
        timestamp: p.timestamp.toISOString(),
        cpuUtilisationPct: p.cpuUtilisationPct,
        ramUtilisationPct: p.ramUtilisationPct,
        runningVmCount: p.runningVmCount,
        powerStatus: p.powerStatus,
      })),
    };
  });

  const snapshots: UtilisationSnapshotDTO[] = rawSnapshots
    .slice()
    .reverse()
    .map((s) => ({
      hostId: s.hostId,
      allocatedCpu: s.allocatedCpu,
      virtualCpuCapacity: s.virtualCpuCapacity,
      cpuUtilisationPct: s.cpuUtilisationPct,
      allocatedRam: s.allocatedRam,
      physicalRamGb: s.physicalRamGb,
      ramUtilisationPct: s.ramUtilisationPct,
      runningVmCount: s.runningVmCount,
      powerStatus: s.powerStatus,
      source: s.source,
      timestamp: s.timestamp.toISOString(),
    }));

  return { hosts: hostIds, snapshots, matrix };
}
