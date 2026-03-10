import * as React from 'react'
import { cn } from '@/lib/utils'

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'
    size?: 'sm' | 'md' | 'lg'
    isLoading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = 'primary', size = 'md', isLoading, children, disabled, ...props }, ref) => {
        const baseStyles =
            'inline-flex items-center justify-center rounded-full font-semibold tracking-[-0.01em] transition-all duration-200 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-55'

        const variants = {
            primary:
                'bg-slate-950 text-stone-50 shadow-[0_18px_34px_rgba(15,23,42,0.18)] hover:-translate-y-0.5 hover:bg-slate-800 focus-visible:shadow-[0_0_0_3px_rgba(15,23,42,0.18)]',
            secondary:
                'border border-[rgba(148,121,92,0.18)] bg-[var(--primary-soft)] text-[var(--primary-strong)] hover:-translate-y-0.5 hover:bg-[#ecd9bf] focus-visible:shadow-[0_0_0_3px_rgba(157,99,40,0.14)]',
            outline:
                'border border-[rgba(148,121,92,0.22)] bg-white/80 text-slate-700 hover:-translate-y-0.5 hover:bg-white focus-visible:shadow-[0_0_0_3px_rgba(157,99,40,0.14)]',
            ghost:
                'text-slate-700 hover:bg-white/70 focus-visible:shadow-[0_0_0_3px_rgba(157,99,40,0.14)]',
            destructive:
                'bg-red-700 text-white shadow-[0_12px_24px_rgba(185,28,28,0.2)] hover:-translate-y-0.5 hover:bg-red-800 focus-visible:shadow-[0_0_0_3px_rgba(220,38,38,0.24)]',
        }

        const sizes = {
            sm: 'h-9 px-3.5 text-xs',
            md: 'h-11 px-5 text-sm',
            lg: 'h-12 px-6 text-sm',
        }

        return (
            <button
                className={cn(baseStyles, variants[variant], sizes[size], className)}
                ref={ref}
                disabled={disabled || isLoading}
                {...props}
            >
                {isLoading && (
                    <svg
                        className="mr-2 h-4 w-4 animate-spin"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                    >
                        <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                        />
                        <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                    </svg>
                )}
                {children}
            </button>
        )
    }
)
Button.displayName = 'Button'

export { Button }
