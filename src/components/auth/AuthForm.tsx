'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowRight, Cloud, Cpu, Lock, Mail, ReceiptIndianRupee, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const isLogin = mode === 'login';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const payload = isLogin
        ? { email, password }
        : { name, email, password, rollNo: rollNo || undefined };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error?.message ?? 'Authentication failed.');
        return;
      }

      const role = data?.user?.role;
      toast.success(isLogin ? 'Welcome back to NimbusLab' : 'Account created successfully');
      router.push(role === 'ADMIN' ? '/admin' : '/dashboard');
      router.refresh();
    } catch {
      toast.error('Network error while connecting to NimbusLab.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-[#F5F5F2] lg:grid-cols-12">
      {/* Left Pastel Editorial Panel */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-[#EEF2F3] via-[#F7F1EB] to-[#EFF3ED] p-12 lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7 border-r border-[#E7E5DF]">
        {/* Soft abstract cloud geometry */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#CFB398]/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-12 h-96 w-96 rounded-full bg-[#6D828B]/15 blur-3xl" />
        <div className="pointer-events-none absolute right-24 bottom-32 h-56 w-56 rounded-full bg-[#A7B5A0]/25 blur-2xl" />

        {/* Brand */}
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#342E1E] text-[#F5F5F2] shadow-sm">
            <Cloud className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <div>
            <p className="text-[16px] font-bold tracking-[0.06em] text-[#342E1E]">NIMBUSLAB</p>
            <p className="text-[11.5px] text-[#6B6454]">Cloud Infrastructure Management</p>
          </div>
        </div>

        {/* Abstract Cluster Illustration Card */}
        <div className="relative mx-auto my-8 w-full max-w-lg space-y-6">
          <div className="space-y-3">
            <span className="inline-flex rounded-full bg-white/80 px-3 py-1 text-[11px] font-medium text-[#6D828B] border border-[#E2DFD8]">
              ABES Engineering College · Cloud Hackathon 2026
            </span>
            <h1 className="text-[34px] font-semibold leading-[1.15] tracking-tight text-[#342E1E]">
              Calm, intelligent control for your cloud cluster.
            </h1>
            <p className="text-[14px] leading-relaxed text-[#6B6454]">
              Orchestrate virtual machines across four physical hosts with Best-Fit &amp; First-Fit
              placement, transactional live migration, tenant isolation, and accurate INR metering.
            </p>
          </div>

          {/* Mini Stylized Host Preview Graphic (purely illustrative architecture diagram) */}
          <div className="grid grid-cols-2 gap-3.5 pt-2">
            {[
              { title: '4 Physical Hosts', sub: '96 vCPU · 128 GB RAM', icon: Cpu, bg: 'bg-white/90', accent: 'text-[#6D828B]' },
              { title: 'Tenant Isolation', sub: 'Role-scoped RBAC & cookies', icon: ShieldCheck, bg: 'bg-white/90', accent: 'text-[#5F7B56]' },
              { title: 'Metered Billing', sub: '₹3/vCPU-hr · ₹0.50/GB-hr', icon: ReceiptIndianRupee, bg: 'bg-white/90', accent: 'text-[#B28135]' },
              { title: 'Live Migration', sub: 'Atomic ACID transactions', icon: Cloud, bg: 'bg-white/90', accent: 'text-[#AE5641]' },
            ].map((item) => (
              <div
                key={item.title}
                className={`${item.bg} rounded-2xl border border-white/80 p-4 shadow-card backdrop-blur-sm`}
              >
                <item.icon className={`h-4 w-4 ${item.accent}`} strokeWidth={1.8} />
                <p className="mt-2.5 text-[13px] font-semibold text-[#342E1E]">{item.title}</p>
                <p className="text-[11.5px] text-[#6B6454]">{item.sub}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-[11.5px] text-[#7C7667]">
          Problem 1 IaaS Simulation · Next.js App Router · MongoDB Atlas
        </p>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:col-span-6 xl:col-span-5">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#342E1E] text-white">
              <Cloud className="h-4 w-4" />
            </div>
            <span className="text-[15px] font-bold tracking-[0.06em] text-[#342E1E]">NIMBUSLAB</span>
          </div>

          <div className="rounded-2xl border border-[#ECEAE4] bg-white p-7 sm:p-8 shadow-elevated/60">
            <div className="mb-6 space-y-1.5">
              <h2 className="text-[24px] font-semibold tracking-tight text-[#342E1E]">
                {isLogin ? 'Sign in' : 'Create account'}
              </h2>
              <p className="text-[13px] text-[#6B6454]">
                {isLogin
                  ? 'Access your NimbusLab infrastructure workspace.'
                  : 'Register as a student tenant to launch virtual machines.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="name" className="text-[12.5px] text-[#4A4331]">
                      Full Name
                    </Label>
                    <Input
                      id="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Sharma"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rollNo" className="text-[12.5px] text-[#4A4331]">
                      Roll Number (Optional)
                    </Label>
                    <Input
                      id="rollNo"
                      value={rollNo}
                      onChange={(e) => setRollNo(e.target.value)}
                      placeholder="2200320100001"
                    />
                  </div>
                </>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-[12.5px] text-[#4A4331]">
                  Email Address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#989386]" />
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@abes.ac.in"
                    className="pl-10"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-[12.5px] text-[#4A4331]">
                  Password
                </Label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#989386]" />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isLogin ? 'Enter your password' : 'Minimum 8 characters'}
                    className="pl-10"
                    required
                    minLength={isLogin ? 1 : 8}
                  />
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full mt-2" disabled={loading}>
                {loading
                  ? isLogin
                    ? 'Signing in…'
                    : 'Creating account…'
                  : isLogin
                    ? 'Sign in to NimbusLab'
                    : 'Create Tenant Account'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="mt-6 text-center text-[13px] text-[#6B6454]">
              {isLogin ? (
                <>
                  New to NimbusLab?{' '}
                  <Link href="/register" className="font-semibold text-[#6D828B] hover:underline">
                    Create a student account
                  </Link>
                </>
              ) : (
                <>
                  Already registered?{' '}
                  <Link href="/login" className="font-semibold text-[#6D828B] hover:underline">
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
