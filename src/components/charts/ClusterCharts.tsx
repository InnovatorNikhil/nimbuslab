'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  LineChart,
  Line,
} from 'recharts';

export interface HostChartDatum {
  hostId: string;
  allocatedCpu: number;
  availableCpu: number;
  allocatedRam: number;
  availableRam: number;
  cpuUtilisationPct: number;
  ramUtilisationPct: number;
  runningVms?: number;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#342E1E',
  border: 'none',
  borderRadius: '10px',
  color: '#FFFFFF',
  fontSize: '12px',
  boxShadow: '0 8px 20px rgba(52,46,30,0.2)',
};

export function HostResourceChart({ data }: { data: HostChartDatum[] }) {
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 0 }} barGap={6}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" vertical={false} />
          <XAxis dataKey="hostId" tick={{ fontSize: 12, fill: '#6B6454' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11.5, fill: '#7C7667' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#F5F5F2' }} />
          <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} iconType="circle" />
          <Bar dataKey="allocatedCpu" name="Used vCPU" stackId="cpu" fill="#6D828B" radius={[0, 0, 4, 4]} />
          <Bar dataKey="availableCpu" name="Free vCPU" stackId="cpu" fill="#D5DEE1" radius={[6, 6, 0, 0]} />
          <Bar dataKey="allocatedRam" name="Used RAM (GB)" stackId="ram" fill="#A7B5A0" radius={[0, 0, 4, 4]} />
          <Bar dataKey="availableRam" name="Free RAM (GB)" stackId="ram" fill="#E3EAE0" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function VmPerHostChart({ data }: { data: HostChartDatum[] }) {
  return (
    <div className="h-[250px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" vertical={false} />
          <XAxis dataKey="hostId" tick={{ fontSize: 12, fill: '#6B6454' }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11.5, fill: '#7C7667' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#F5F5F2' }} />
          <Bar dataKey="runningVms" name="Running VMs" fill="#CFB398" radius={[8, 8, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const PIE_COLORS: Record<string, string> = {
  Running: '#A7B5A0',
  Stopped: '#CBCCCE',
  Terminated: '#AE5641',
};

export function VmDistributionPie({
  data,
}: {
  data: Array<{ name: string; value: number }>;
}) {
  const nonZero = data.filter((d) => d.value > 0);
  if (nonZero.length === 0) {
    return (
      <div className="flex h-[260px] items-center justify-center text-[13px] text-[#7C7667]">
        No virtual machines provisioned yet.
      </div>
    );
  }

  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={nonZero}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="46%"
            innerRadius={58}
            outerRadius={88}
            paddingAngle={3}
            stroke="none"
          >
            {nonZero.map((entry) => (
              <Cell key={entry.name} fill={PIE_COLORS[entry.name] ?? '#6D828B'} />
            ))}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: '12px' }} iconType="circle" />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function UtilisationTimeSeriesChart({
  data,
  dataKey,
  label,
  color,
  softColor,
}: {
  data: Array<{ label: string; value: number }>;
  dataKey?: string;
  label: string;
  color: string;
  softColor: string;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-[240px] items-center justify-center text-[13px] text-[#7C7667]">
        No snapshots recorded yet.
      </div>
    );
  }

  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id={`grad-${label.replace(/\s+/g, '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={softColor} stopOpacity={0.7} />
              <stop offset="95%" stopColor={softColor} stopOpacity={0.05} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7C7667' }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#7C7667' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Area
            type="monotone"
            dataKey={dataKey ?? 'value'}
            name={label}
            stroke={color}
            strokeWidth={2.2}
            fill={`url(#grad-${label.replace(/\s+/g, '')})`}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BillingTrendChart({
  data,
}: {
  data: Array<{ label: string; cpu: number; ram: number; total: number }>;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-[240px] items-center justify-center text-[13px] text-[#7C7667]">
        No billing history available yet.
      </div>
    );
  }

  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7C7667' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#7C7667' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: '12px' }} iconType="circle" />
          <Line type="monotone" dataKey="total" name="Total (₹)" stroke="#CD9E53" strokeWidth={2.4} dot={{ r: 3 }} />
          <Line type="monotone" dataKey="cpu" name="CPU (₹)" stroke="#6D828B" strokeWidth={1.8} dot={false} />
          <Line type="monotone" dataKey="ram" name="RAM (₹)" stroke="#A7B5A0" strokeWidth={1.8} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
