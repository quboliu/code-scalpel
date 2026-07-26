'use client'

import * as React from 'react'
import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export interface SearchInputProps {
    value: string
    onChange: (value: string) => void
    placeholder?: string
    'aria-label': string
    /** 提供后接管清除按钮点击；缺省时清除回退为 onChange('')。空值/disabled 时不显示清除按钮。 */
    onClear?: () => void
    /** 清除按钮的可访问名（必填，独立于输入框 aria-label）：由消费者按 locale 提供，组件不设英文默认。 */
    clearLabel: string
    disabled?: boolean
    className?: string
}

// 复用 ui/Input 的 shadcn token 与 focus-visible 契约，只加装饰图标与清除位，不引入第三套搜索框视觉。
const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
    { value, onChange, placeholder, 'aria-label': ariaLabel, onClear, clearLabel, disabled, className },
    ref
) {
    const showClear = !disabled && value.length > 0
    const handleClear = () => {
        if (onClear) onClear()
        else onChange('')
    }

    return (
        <div className="relative w-full">
            <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
                ref={ref}
                type="search"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                aria-label={ariaLabel}
                disabled={disabled}
                className={cn('pl-9 [&::-webkit-search-cancel-button]:appearance-none', showClear && 'pr-9', className)}
            />
            {showClear && (
                <button
                    type="button"
                    aria-label={clearLabel}
                    onClick={handleClear}
                    className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
            )}
        </div>
    )
})
SearchInput.displayName = 'SearchInput'

export { SearchInput }
