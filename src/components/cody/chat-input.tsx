'use client'

import { FormEvent, KeyboardEvent, useRef, useState } from 'react'
import { ArrowUp, Square } from 'lucide-react'

interface ChatInputProps {
    onSend: (message: string) => void
    onCancel?: () => void
    isStreaming: boolean
    placeholder?: string
    autoFocus?: boolean
}

export function ChatInput({ onSend, onCancel, isStreaming, placeholder, autoFocus }: ChatInputProps) {
    const [input, setInput] = useState('')
    const textareaRef = useRef<HTMLTextAreaElement>(null)

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault()
        const trimmed = input.trim()
        if (!trimmed || isStreaming) return
        onSend(trimmed)
        setInput('')
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto'
        }
    }

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleSubmit(e)
        }
    }

    const handleInput = () => {
        const el = textareaRef.current
        if (el) {
            el.style.height = 'auto'
            el.style.height = Math.min(el.scrollHeight, 200) + 'px'
        }
    }

    return (
        <form onSubmit={handleSubmit} className="relative">
            <div className="relative flex items-end rounded-2xl border border-border/60 bg-background shadow-sm transition-shadow focus-within:shadow-md focus-within:border-border">
                <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onInput={handleInput}
                    placeholder={placeholder || '输入你的问题...'}
                    rows={1}
                    autoFocus={autoFocus}
                    className="flex-1 resize-none bg-transparent px-4 py-3 pr-12 text-sm outline-none placeholder:text-muted-foreground/50 max-h-[200px]"
                />
                <div className="absolute bottom-2 right-2">
                    {isStreaming ? (
                        <button
                            type="button"
                            onClick={onCancel}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive text-destructive-foreground transition-colors hover:bg-destructive/90"
                        >
                            <Square className="h-3.5 w-3.5" />
                        </button>
                    ) : (
                        <button
                            type="submit"
                            disabled={!input.trim()}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                            <ArrowUp className="h-4 w-4" />
                        </button>
                    )}
                </div>
            </div>
        </form>
    )
}
