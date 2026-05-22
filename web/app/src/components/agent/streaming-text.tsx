'use client'

import { MarkdownView } from '@/components/doc-collection/MarkdownView'

interface StreamingTextProps {
    text: string
    isStreaming?: boolean
}

export function StreamingText({ text, isStreaming = false }: StreamingTextProps) {
    if (!text) return null

    return (
        <div>
            <MarkdownView markdown={text} compact />
            {isStreaming && (
                <span className="inline-block w-2 h-4 bg-foreground/70 animate-pulse ml-0.5" />
            )}
        </div>
    )
}
