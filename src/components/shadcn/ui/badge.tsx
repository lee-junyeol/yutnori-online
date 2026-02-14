import * as React from 'react';
import { cn } from '../../../lib/utils';

interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'secondary' | 'outline';
}

const variantClass: Record<NonNullable<BadgeProps['variant']>, string> = {
  default: 'bg-amber-600 text-white border-transparent',
  secondary: 'bg-slate-100 text-slate-900 border-transparent dark:bg-slate-700 dark:text-slate-100',
  outline: 'border border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200',
};

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <div
      className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors', variantClass[variant], className)}
      {...props}
    />
  );
}
