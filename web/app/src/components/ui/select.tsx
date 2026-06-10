import * as React from 'react'
import { cn } from '@/lib/utils'

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
    label?: string
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
    ({ className, label, id, children, ...props }, ref) => {
        // useId 必须无条件调用（hook 顺序稳定），再作为 id 缺省回退。
        const generatedId = React.useId()
        const selectId = id || generatedId

        return (
            <div className="w-full">
                {label && (
                    <label htmlFor={selectId} className="mb-2 block text-sm font-medium text-foreground">
                        {label}
                    </label>
                )}
                <select
                    id={selectId}
                    className={cn(
                        'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
                        className
                    )}
                    ref={ref}
                    {...props}
                >
                    {children}
                </select>
            </div>
        )
    }
)
Select.displayName = 'Select'

export { Select }
