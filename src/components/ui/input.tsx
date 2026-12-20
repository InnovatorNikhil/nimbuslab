import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        'flex h-10 w-full rounded-xl border border-[#E4E1DA] bg-white px-3.5 py-2 text-[13px] text-[#342E1E] transition-colors placeholder:text-[#989386] focus-visible:outline-none focus-visible:border-[#6D828B] focus-visible:ring-2 focus-visible:ring-[#6D828B]/20 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
Input.displayName = 'Input';
