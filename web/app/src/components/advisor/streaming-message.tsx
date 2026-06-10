'use client'

import { Loader2, RefreshCw, Wrench } from 'lucide-react'
import type { AdvisorStreamState } from '@/stores/useAdvisorStore'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { useI18n } from '@/lib/i18n'

interface StreamingMessageProps {
    stream: AdvisorStreamState
    onRetry?: () => void | Promise<void>
}

// ChatGPT 式：无头像。思考时直接显 thinking，有文字则全宽纯文本输出。
export function StreamingMessage({ stream, onRetry }: StreamingMessageProps) {
    // useI18n 必须在任何 early return 之前无条件调用（hook 顺序稳定）。
    const { t } = useI18n()
    if (stream.status === 'idle' || stream.status === 'done') return null

    const hasText = stream.textDelta.length > 0
    const hasTools = stream.toolUses.size > 0
    const isConnecting = stream.status === 'connecting'

    return (
        <div className="w-full space-y-2 text-sm">
            {/* Tool calls */}
            {hasTools && (
                <div className="space-y-1.5">
                    {Array.from(stream.toolUses.entries()).map(([id, tool]) => {
                        const result = stream.toolResults.get(id)
                        return (
                            <div
                                key={id}
                                className="flex w-fit items-center gap-2 rounded-lg border border-border/40 bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground"
                            >
                                <Wrench className="h-3 w-3 shrink-0" />
                                <span className="font-medium">{tool.name || tool.tool_name}</span>
                                {result ? (
                                    <span className="text-green-600">done</span>
                                ) : (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                            </div>
                        )
                    })}
                </div>
            )}

            {/* Streaming text（全宽、无气泡） / thinking 指示 */}
            {hasText ? (
                <MarkdownView markdown={stream.textDelta} compact />
            ) : isConnecting || !hasTools ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t('cody.thinking')}</span>
                </div>
            ) : null}

            {/* Error + retry */}
            {stream.status === 'failed' && stream.error && (
                <div className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                    <p className="mb-3">{stream.error}</p>
                    {onRetry && (
                        <button
                            type="button"
                            onClick={() => void onRetry()}
                            className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs text-destructive transition-colors hover:bg-destructive/20"
                        >
                            <RefreshCw className="h-3 w-3" />
                            {t('common.retry')}
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}
