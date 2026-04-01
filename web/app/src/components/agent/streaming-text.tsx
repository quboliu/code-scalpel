'use client'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface StreamingTextProps {
    text: string
    isStreaming?: boolean
}

export function StreamingText({ text, isStreaming = false }: StreamingTextProps) {
    if (!text) return null

    return (
        <div className="prose prose-sm max-w-none dark:prose-invert">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {text}
            </ReactMarkdown>
            {isStreaming && (
                <span className="inline-block w-2 h-4 bg-foreground/70 animate-pulse ml-0.5" />
            )}
        </div>
    )
}
