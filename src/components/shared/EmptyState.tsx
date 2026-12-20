'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DFDCD3] bg-white/70 px-6 py-14 text-center">
      <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F5F2] text-[#6D828B]">
        <Icon className="h-5 w-5" strokeWidth={1.8} />
      </div>
      <h3 className="text-[15px] font-semibold text-[#342E1E]">{title}</h3>
      <p className="mt-1 max-w-md text-[13px] text-[#6B6454] leading-relaxed">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-[26px] sm:text-[28px] font-semibold leading-tight tracking-tight text-[#342E1E]">
          {title}
        </h1>
        {description ? (
          <p className="text-[13.5px] text-[#6B6454] max-w-2xl">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
