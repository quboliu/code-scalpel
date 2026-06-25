'use client'

import { KeyboardEvent, useState } from 'react'
import { X } from 'lucide-react'

export interface TagInputProps {
    value: string[]
    onChange: (tags: string[]) => void
    placeholder?: string
    readOnly?: boolean
    size?: 'sm' | 'md'
}

export function TagInput({ value, onChange, placeholder = '新增标签，回车确认', readOnly = false, size = 'md' }: TagInputProps) {
    const [draft, setDraft] = useState('')

    const addTag = (raw: string) => {
        const t = raw.trim().replace(/^#/, '')
        if (!t) return
        if (value.includes(t)) return
        onChange([...value, t])
        setDraft('')
    }

    const removeTag = (t: string) => {
        onChange(value.filter((x) => x !== t))
    }

    const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            addTag(draft)
        } else if (e.key === 'Backspace' && !draft && value.length > 0) {
            removeTag(value[value.length - 1])
        }
    }

    const chipClass =
        size === 'sm'
            ? 'text-[11px] px-1.5 py-0.5'
            : 'text-xs px-2 py-0.5'

    return (
        <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 focus-within:ring-1 focus-within:ring-ring/40">
            {value.map((tag) => (
                <span
                    key={tag}
                    className={`inline-flex items-center gap-1 rounded-full bg-muted font-medium text-foreground ${chipClass}`}
                >
                    #{tag}
                    {!readOnly && (
                        <button
                            type="button"
                            onClick={() => removeTag(tag)}
                            className="rounded-full text-muted-foreground/60 hover:text-foreground"
                            aria-label={`remove ${tag}`}
                        >
                            <X className="h-3 w-3" />
                        </button>
                    )}
                </span>
            ))}
            {!readOnly && (
                <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKey}
                    onBlur={() => draft && addTag(draft)}
                    placeholder={value.length === 0 ? placeholder : ''}
                    className="min-w-[120px] flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/40"
                />
            )}
        </div>
    )
}
