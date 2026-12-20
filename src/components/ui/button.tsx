import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-[13px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D828B]/40 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-[#342E1E] text-white shadow-sm hover:bg-[#49422F]',
        slate: 'bg-[#6D828B] text-white shadow-sm hover:bg-[#5B7079]',
        destructive: 'bg-[#AE5641] text-white shadow-sm hover:bg-[#974836]',
        outline: 'border border-[#E2DFD8] bg-white text-[#342E1E] hover:bg-[#F5F5F2]',
        secondary: 'bg-[#F0EFEA] text-[#342E1E] hover:bg-[#E7E5DF]',
        ghost: 'text-[#6B6454] hover:bg-[#F0EFEA] hover:text-[#342E1E]',
        link: 'text-[#6D828B] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-lg px-3 text-xs',
        lg: 'h-10 rounded-xl px-6 text-sm',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  }
);
Button.displayName = 'Button';
