import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled}
        className={cn(
          'inline-flex items-center justify-center rounded-xl font-semibold transition-all duration-200',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sweet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-900',
          'disabled:opacity-50 disabled:pointer-events-none',
          'active:scale-[0.97]',
          {
            primary:
              'bg-gradient-to-r from-sweet-500 to-sweet-600 text-white hover:from-sweet-400 hover:to-sweet-500 shadow-lg shadow-sweet-500/25',
            secondary:
              'bg-surface-700 text-sweet-100 hover:bg-surface-600 border border-surface-600',
            ghost:
              'text-sweet-300 hover:text-sweet-100 hover:bg-surface-700',
            danger:
              'bg-danger/20 text-danger hover:bg-danger/30 border border-danger/30',
          }[variant],
          {
            sm: 'h-9 px-4 text-sm',
            md: 'h-11 px-6 text-base',
            lg: 'h-14 px-8 text-lg',
          }[size],
          className
        )}
        {...props}
      />
    )
  }
)

Button.displayName = 'Button'
