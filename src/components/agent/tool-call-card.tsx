'use client'

import { useState } from 'react'
import {
    ChevronDown,
    ChevronRight,
    CircleCheck,
    CircleX,
    Loader2,
    CircleDot,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import type { ToolUseEventData, ToolResultEventData, ToolCategory } from '@/lib/types/agent'

const categoryColors: Record<ToolCategory, string> = {
    graph: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
    file: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
    meta: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
    generation: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200',
}

interface ToolCallCardProps {
    toolUse: ToolUseEventData
    toolResult?: ToolResultEventData
    category?: ToolCategory
    defaultExpanded?: boolean
}

export function ToolCallCard({ toolUse, toolResult, category, defaultExpanded = false }: ToolCallCardProps) {
    const [expanded, setExpanded] = useState(defaultExpanded)

    const status = toolResult
        ? toolResult.is_error ? 'failed' : 'success'
        : 'running'

    const StatusIcon = status === 'success' ? CircleCheck
        : status === 'failed' ? CircleX
        : status === 'running' ? Loader2
        : CircleDot

    return (
        <div className="border rounded-lg overflow-hidden">
            <button
                type="button"
                onClick={() => setExpanded(!expanded)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/50 transition-colors"
            >
                <StatusIcon className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    status === 'success' && 'text-green-600',
                    status === 'failed' && 'text-destructive',
                    status === 'running' && 'text-blue-600 animate-spin',
                )} />
                <span className="font-mono text-xs font-medium">{toolUse.tool_name}</span>
                {category && (
                    <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', categoryColors[category])}>
                        {category}
                    </Badge>
                )}
                {toolResult?.duration_ms != null && toolResult.duration_ms > 0 && (
                    <span className="ml-auto text-[11px] text-muted-foreground">
                        {toolResult.duration_ms}ms
                    </span>
                )}
                {expanded
                    ? <ChevronDown className="h-3 w-3 text-muted-foreground ml-auto" />
                    : <ChevronRight className="h-3 w-3 text-muted-foreground ml-auto" />
                }
            </button>

            {expanded && (
                <div className="border-t px-3 py-2 space-y-2 bg-muted/30">
                    {/* Input args */}
                    <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                            输入参数
                        </div>
                        <pre className="text-xs bg-background p-2 rounded overflow-auto max-h-40 border">
                            {JSON.stringify(toolUse.args, null, 2)}
                        </pre>
                    </div>

                    {/* Output result */}
                    {toolResult && (
                        <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                                {toolResult.is_error ? '错误' : '输出结果'}
                            </div>
                            <pre className={cn(
                                'text-xs p-2 rounded overflow-auto max-h-60 border',
                                toolResult.is_error && 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200',
                            )}>
                                {formatOutput(toolResult.result)}
                            </pre>
                        </div>
                    )}

                    {/* Loading indicator */}
                    {!toolResult && (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            执行中...
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

function formatOutput(output: string): string {
    try {
        const parsed = JSON.parse(output)
        return JSON.stringify(parsed, null, 2)
    } catch {
        return output
    }
}
