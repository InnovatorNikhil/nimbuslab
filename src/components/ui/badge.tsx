import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-[#EEF2F3] text-[#4E646E]',
        secondary: 'bg-[#F0EFEA] text-[#5B5445]',
        destructive: 'bg-[#F8ECE8] text-[#AE5641]',
        success: 'bg-[#EAF2E6] text-[#4B6B43]',
        warning: 'bg-[#FBF3E4] text-[#9A6F26]',
        beige: 'bg-[#F7F1EB] text-[#7D6045]',
        muted: 'bg-[#EFEFED] text-[#6E7074]',
        outline: 'border border-[#E4E1DA] bg-white text-[#5B5445]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
