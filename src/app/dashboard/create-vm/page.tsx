'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  HardDrive,
  Server,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader, ResourceProgress } from '@/components/design-system';
import { SYSTEM_CONFIG } from '@/config/systemConfig';
import { formatCurrency } from '@/lib/formatters';
import type { AiRecommendationDTO, HostDTO, OSImageDTO, VirtualMachineDTO } from '@/types';

const STEPS = [
  { id: 1, title: 'VM Name' },
  { id: 2, title: 'Operating System' },
  { id: 3, title: 'Configure CPU' },
  { id: 4, title: 'Configure RAM' },
  { id: 5, title: 'Review' },
  { id: 6, title: 'Complete' },
] as const;

export default function CreateVmWizardPage() {
  const [step, setStep] = useState(1);
  const [images, setImages] = useState<OSImageDTO[]>([]);
  const [hosts, setHosts] = useState<HostDTO[]>([]);
  const [name, setName] = useState('');
  const [osImageId, setOsImageId] = useState('ubuntu-24-04');
  const [cpu, setCpu] = useState(2);
  const [ram, setRam] = useState(4);
  const [creating, setCreating] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    vm: VirtualMachineDTO;
    placementReason: string;
  } | null>(null);

  // Bonus D: AI Sizing Assistant
  const [prompt, setPrompt] = useState('');
  const [advising, setAdvising] = useState(false);
  const [recommendation, setRecommendation] = useState<AiRecommendationDTO | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/images', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/hosts', { cache: 'no-store' }).then((r) => r.json()),
    ])
      .then(([imgData, hostData]) => {
        if (Array.isArray(imgData.images) && imgData.images.length > 0) setImages(imgData.images);
        if (Array.isArray(hostData.hosts)) setHosts(hostData.hosts);
      })
      .catch(() => undefined);
  }, []);

  const imageList = images.length > 0 ? images : SYSTEM_CONFIG.initialOsImages;
  const selectedImage = imageList.find((i) => i.imageId === osImageId) ?? imageList[0];
  const hourlyEstimate =
    cpu * SYSTEM_CONFIG.billing.cpuPerVcpuHour + ram * SYSTEM_CONFIG.billing.ramPerGbHour;

  const eligibleHostsCount = hosts.filter(
    (h) => h.powerStatus === 'ON' && h.availableCpu >= cpu && h.availableRam >= ram
  ).length;

  const handleRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 5) {
      toast.error('Please describe your workload in a few words.');
      return;
    }
    setAdvising(true);
    try {
      const res = await fetch('/api/ai/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? 'Recommendation failed.');
      setRecommendation(data.recommendation);
      toast.success('Sizing recommendation ready.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Recommendation failed.');
    } finally {
      setAdvising(false);
    }
  };

  const applyRecommendation = () => {
    if (!recommendation) return;
    setOsImageId(recommendation.osImageId);
    setCpu(recommendation.cpu);
    setRam(recommendation.ram);
    toast.info('Applied recommended OS, CPU, and RAM.');
  };

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await fetch('/api/vms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          cpu: Number(cpu),
          ram: Number(ram),
          osImageId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error?.message ?? 'VM creation rejected.');
        return;
      }
      setCreatedResult(data);
      setStep(6);
      toast.success(`VM "${data.vm.name}" placed on ${data.vm.hostId}.`);
    } catch {
      toast.error('Network error while creating VM.');
    } finally {
      setCreating(false);
    }
  };

  const canProceed = () => {
    if (step === 1) return name.trim().length >= 2 && /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(name.trim());
    if (step === 2) return Boolean(osImageId);
    if (step === 3) return cpu >= SYSTEM_CONFIG.vmLimits.minCpu && cpu <= SYSTEM_CONFIG.vmLimits.maxCpu;
    if (step === 4) return ram >= SYSTEM_CONFIG.vmLimits.minRamGb && ram <= SYSTEM_CONFIG.vmLimits.maxRamGb;
    return true;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Virtual Machine"
        description="Follow the guided wizard to provision a VM with real-time cluster availability verification."
      />

      {/* Stepper Bar */}
      <div className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-[#ECEAE4] bg-white p-4 shadow-card">
        {STEPS.map((s, idx) => {
          const done = step > s.id;
          const active = step === s.id;
          return (
            <div key={s.id} className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={step === 6 || s.id > step}
                onClick={() => s.id < step && setStep(s.id)}
                className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  active
                    ? 'bg-[#342E1E] text-white'
                    : done
                      ? 'bg-[#EFF3ED] text-[#4B6B43]'
                      : 'bg-[#F5F5F2] text-[#7C7667]'
                }`}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20 text-[11px] font-semibold">
                  {done ? <Check className="h-3 w-3" /> : s.id}
                </span>
                <span>{s.title}</span>
              </button>
              {idx < STEPS.length - 1 ? <div className="h-px w-4 bg-[#E4E1DA]" /> : null}
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Wizard Card */}
        <div className="lg:col-span-8 rounded-2xl border border-[#ECEAE4] bg-white p-6 sm:p-8 shadow-card">
          {step === 1 ? (
            <div className="space-y-4">
              <h2 className="text-[19px] font-semibold text-[#342E1E]">1. Name your virtual machine</h2>
              <p className="text-[13px] text-[#6B6454]">
                Use letters, numbers, hyphens, dots, or underscores (2–64 characters).
              </p>
              <div className="space-y-1.5 pt-2">
                <Label htmlFor="wizard-name">VM Name</Label>
                <Input
                  id="wizard-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="python-lab-01"
                  maxLength={64}
                />
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <h2 className="text-[19px] font-semibold text-[#342E1E]">2. Select operating system</h2>
              <p className="text-[13px] text-[#6B6454]">
                Choose a curated Linux image from the NimbusLab catalogue.
              </p>
              <div className="grid gap-3.5 sm:grid-cols-2 pt-2">
                {imageList.map((img) => {
                  const selected = osImageId === img.imageId;
                  return (
                    <button
                      key={img.imageId}
                      type="button"
                      onClick={() => setOsImageId(img.imageId)}
                      className={`rounded-2xl border p-4 text-left transition-all ${
                        selected
                          ? 'border-[#6D828B] bg-[#EEF2F3]/60 ring-2 ring-[#6D828B]/20'
                          : 'border-[#ECEAE4] bg-white hover:border-[#CFCBC2]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[14px] font-semibold text-[#342E1E]">{img.name}</span>
                        {selected ? <CheckCircle2 className="h-4 w-4 text-[#6D828B]" /> : null}
                      </div>
                      <p className="mt-1.5 text-[12px] text-[#6B6454] line-clamp-2">
                        {img.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-5">
              <h2 className="text-[19px] font-semibold text-[#342E1E]">3. Configure virtual CPU</h2>
              <p className="text-[13px] text-[#6B6454]">
                Single-host ceiling: {SYSTEM_CONFIG.vmLimits.maxCpu} vCPU (₹{SYSTEM_CONFIG.billing.cpuPerVcpuHour}/vCPU-hour).
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {[1, 2, 4, 6, 8, 12, 16].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCpu(preset)}
                    className={`rounded-xl border px-4 py-2 text-[13px] font-semibold transition-colors ${
                      cpu === preset
                        ? 'border-[#342E1E] bg-[#342E1E] text-white'
                        : 'border-[#E4E1DA] bg-white text-[#342E1E] hover:bg-[#F5F5F2]'
                    }`}
                  >
                    {preset} vCPU
                  </button>
                ))}
              </div>
              <div className="max-w-xs space-y-1.5">
                <Label htmlFor="wizard-cpu">Custom vCPU (1–{SYSTEM_CONFIG.vmLimits.maxCpu})</Label>
                <Input
                  id="wizard-cpu"
                  type="number"
                  min={SYSTEM_CONFIG.vmLimits.minCpu}
                  max={SYSTEM_CONFIG.vmLimits.maxCpu}
                  value={cpu}
                  onChange={(e) => setCpu(Number(e.target.value))}
                />
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-5">
              <h2 className="text-[19px] font-semibold text-[#342E1E]">4. Configure memory (RAM)</h2>
              <p className="text-[13px] text-[#6B6454]">
                RAM overcommit is disabled. Single-host ceiling: {SYSTEM_CONFIG.vmLimits.maxRamGb} GB (₹{SYSTEM_CONFIG.billing.ramPerGbHour}/GB-hour).
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {[2, 4, 8, 12, 16, 24, 32].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRam(preset)}
                    className={`rounded-xl border px-4 py-2 text-[13px] font-semibold transition-colors ${
                      ram === preset
                        ? 'border-[#342E1E] bg-[#342E1E] text-white'
                        : 'border-[#E4E1DA] bg-white text-[#342E1E] hover:bg-[#F5F5F2]'
                    }`}
                  >
                    {preset} GB
                  </button>
                ))}
              </div>
              <div className="max-w-xs space-y-1.5">
                <Label htmlFor="wizard-ram">Custom RAM GB (1–{SYSTEM_CONFIG.vmLimits.maxRamGb})</Label>
                <Input
                  id="wizard-ram"
                  type="number"
                  min={SYSTEM_CONFIG.vmLimits.minRamGb}
                  max={SYSTEM_CONFIG.vmLimits.maxRamGb}
                  value={ram}
                  onChange={(e) => setRam(Number(e.target.value))}
                />
              </div>
            </div>
          ) : null}

          {step === 5 ? (
            <div className="space-y-5">
              <h2 className="text-[19px] font-semibold text-[#342E1E]">5. Review configuration</h2>
              <div className="grid gap-3 sm:grid-cols-2 rounded-2xl bg-[#F8F8F5] p-5 text-[13px]">
                <div>
                  <p className="text-[11px] text-[#7C7667]">VM Name</p>
                  <p className="font-semibold text-[#342E1E]">{name}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#7C7667]">Operating System</p>
                  <p className="font-semibold text-[#342E1E]">{selectedImage?.name}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#7C7667]">vCPU Allocation</p>
                  <p className="font-semibold text-[#342E1E]">{cpu} vCPU</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#7C7667]">RAM Allocation</p>
                  <p className="font-semibold text-[#342E1E]">{ram} GB RAM</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EFE2C6] bg-[#FBF3E4] px-5 py-4">
                <div>
                  <p className="text-[12px] font-medium text-[#7F5E24]">Estimated hourly running cost</p>
                  <p className="text-[11px] text-[#916A25]">
                    Only charged while RUNNING ({cpu} × ₹{SYSTEM_CONFIG.billing.cpuPerVcpuHour} + {ram} × ₹{SYSTEM_CONFIG.billing.ramPerGbHour})
                  </p>
                </div>
                <p className="text-[20px] font-semibold text-[#342E1E] tabular-nums">
                  {formatCurrency(hourlyEstimate)}/hr
                </p>
              </div>

              <div className="rounded-xl border border-[#ECEAE4] px-4 py-3 text-[12.5px] text-[#5C5546]">
                Cluster availability check:{' '}
                <strong className={eligibleHostsCount > 0 ? 'text-[#4B6B43]' : 'text-[#AE5641]'}>
                  {eligibleHostsCount} of {hosts.length || 4} host(s)
                </strong>{' '}
                currently have enough free vCPU and RAM.
              </div>
            </div>
          ) : null}

          {step === 6 && createdResult ? (
            <div className="space-y-5 text-center py-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF3ED] text-[#4B6B43]">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-[22px] font-semibold text-[#342E1E]">
                  VM Provisioned Successfully
                </h2>
                <p className="text-[13px] text-[#6B6454]">
                  <strong>{createdResult.vm.name}</strong> ({createdResult.vm.vmId}) is now{' '}
                  <strong>RUNNING</strong> on <strong>{createdResult.vm.hostId}</strong>.
                </p>
              </div>
              <div className="mx-auto max-w-md rounded-2xl bg-[#F8F8F5] p-4 text-left text-[12.5px] space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-[#342E1E]">
                  <Server className="h-4 w-4 text-[#6D828B]" />
                  Assigned Host: {createdResult.vm.hostId} ({createdResult.vm.placementPolicyUsed})
                </div>
                <p className="text-[#6B6454] leading-relaxed">{createdResult.placementReason}</p>
              </div>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Button asChild>
                  <Link href="/dashboard/vms">View My Virtual Machines</Link>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setCreatedResult(null);
                    setName('');
                    setStep(1);
                  }}
                >
                  Create Another VM
                </Button>
              </div>
            </div>
          ) : null}

          {/* Wizard Navigation Footer */}
          {step < 6 ? (
            <div className="mt-8 flex items-center justify-between border-t border-[#F0EEE8] pt-5">
              <Button
                type="button"
                variant="outline"
                disabled={step === 1 || creating}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>

              {step < 5 ? (
                <Button
                  type="button"
                  disabled={!canProceed()}
                  onClick={() => setStep((s) => Math.min(5, s + 1))}
                >
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button type="button" variant="slate" disabled={creating} onClick={handleCreate}>
                  {creating ? 'Allocating host…' : 'Create VM'}
                  <Check className="h-4 w-4" />
                </Button>
              )}
            </div>
          ) : null}
        </div>

        {/* Right Sidebar: Live Availability + AI Sizing Assistant */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-[#ECEAE4] bg-white p-5 shadow-card space-y-3.5">
            <h3 className="text-[14px] font-semibold text-[#342E1E]">Cluster Availability</h3>
            {hosts.length === 0 ? (
              <p className="text-[12px] text-[#7C7667]">Loading live host headroom…</p>
            ) : (
              hosts.map((h) => (
                <div key={h.hostId} className="space-y-2 rounded-xl bg-[#F8F8F5] p-3">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#342E1E]">{h.hostId}</span>
                    <span className="text-[11px] text-[#7C7667]">{h.powerStatus}</span>
                  </div>
                  <ResourceProgress
                    label="vCPU"
                    used={h.allocatedCpu}
                    total={h.virtualCpuCapacity}
                    unit="vCPU"
                    pct={h.cpuUtilisationPct}
                    variant="cpu"
                  />
                  <ResourceProgress
                    label="RAM"
                    used={h.allocatedRam}
                    total={h.physicalRamGb}
                    unit="GB"
                    pct={h.ramUtilisationPct}
                    variant="ram"
                  />
                </div>
              ))
            )}
          </div>

          {/* Bonus D: AI Sizing Assistant */}
          <div className="rounded-2xl border border-[#E7DCCF] bg-gradient-to-b from-[#F7F1EB]/70 to-white p-5 shadow-card space-y-3.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#B28135]" />
              <h3 className="text-[14px] font-semibold text-[#342E1E]">AI Sizing Assistant</h3>
            </div>
            <p className="text-[12px] text-[#6B6454]">
              Describe your workload. Recommendations never auto-create a VM without your approval.
            </p>
            <form onSubmit={handleRecommend} className="space-y-2.5">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                placeholder='e.g. "Python lab for 40 students"'
                className="w-full rounded-xl border border-[#E4E1DA] bg-white px-3 py-2 text-[12.5px] text-[#342E1E] placeholder:text-[#989386] focus:border-[#6D828B] focus:outline-none"
              />
              <Button type="submit" variant="outline" size="sm" className="w-full" disabled={advising}>
                <Wand2 className="h-3.5 w-3.5 text-[#B28135]" />
                {advising ? 'Analyzing…' : 'Recommend Sizing'}
              </Button>
            </form>

            {recommendation ? (
              <div className="rounded-xl border border-[#E7DCCF] bg-white p-3.5 space-y-2.5 text-[12px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#7F5E24]">
                    {recommendation.workloadCategory}
                  </span>
                  <span className="text-[10.5px] text-[#7C7667]">{recommendation.provider}</span>
                </div>
                <div className="flex items-center gap-3 text-[#342E1E] font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Cpu className="h-3.5 w-3.5 text-[#6D828B]" /> {recommendation.cpu} vCPU
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <HardDrive className="h-3.5 w-3.5 text-[#728A69]" /> {recommendation.ram} GB
                  </span>
                </div>
                <p className="text-[#4A4331]">{recommendation.osImageName}</p>
                <p className="text-[11.5px] text-[#6B6454] leading-relaxed">
                  {recommendation.rationale}
                </p>
                <Button size="sm" className="w-full" onClick={applyRecommendation}>
                  Apply to Wizard
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
