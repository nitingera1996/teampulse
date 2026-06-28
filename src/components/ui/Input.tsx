import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

type InputProps = React.InputHTMLAttributes<HTMLInputElement>

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          'h-12 w-full rounded-xl border border-surface-600 bg-surface-800 px-4 text-sweet-50',
          'placeholder:text-surface-500 focus:border-sweet-500 focus:outline-none focus:ring-2 focus:ring-sweet-500/20',
          'transition-colors duration-200',
          className
        )}
        {...props}
      />
    )
  }
)

Input.displayName = 'Input'
