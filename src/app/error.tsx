'use client';

import { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[NimbusLab UI Error Boundary]', error.digest ?? error.name);
  }, [error]);

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-[#F5F5F2] p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#ECEAE4] bg-white p-8 text-center shadow-card">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F8ECE8] text-[#AE5641]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="text-[20px] font-semibold text-[#342E1E]">Something went wrong</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-[#6B6454]">
          NimbusLab encountered a temporary error while loading this view. Please try again.
        </p>
        {error.digest ? (
          <p className="mt-3 text-[11px] text-[#8A8374]">Reference ID: {error.digest}</p>
        ) : null}
        <Button className="mt-6 w-full" onClick={reset}>
          <RefreshCw className="h-4 w-4" />
          Try again
        </Button>
      </div>
    </div>
  );
}
