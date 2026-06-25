'use client'

import { useState } from 'react'
import {
    ChevronDown,
    ChevronRight,
    CircleCheck,
    CircleX,
    GitBranch,
    Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import type { AgentNode } from '@/lib/types/agent'

interface AgentTreeProps {
    agents: AgentNode[]
}

export function AgentTree({ agents }: AgentTreeProps) {
    if (agents.length === 0) return null

    // Build tree: find root agents (those without a parent in the list)
    const agentIds = new Set(agents.map(a => a.id))
    const rootAgents = agents.filter(a => !a.parentId || !agentIds.has(a.parentId))

    // Build children map
    const childrenMap = new Map<string, AgentNode[]>()
    for (const agent of agents) {
        if (agent.parentId) {
            const children = childrenMap.get(agent.parentId) || []
            children.push(agent)
            childrenMap.set(agent.parentId, children)
        }
    }

    return (
        <div className="border rounded-lg p-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                <GitBranch className="h-3 w-3" />
                子 Agent 执行树
            </h4>
            <div className="space-y-1">
                {rootAgents.map(agent => (
                    <AgentNodeView
                        key={agent.id}
                        agent={agent}
                        childrenMap={childrenMap}
                        depth={0}
                    />
                ))}
            </div>
        </div>
    )
}

function AgentNodeView({ agent, childrenMap, depth }: {
    agent: AgentNode
    childrenMap: Map<string, AgentNode[]>
    depth: number
}) {
    const [expanded, setExpanded] = useState(agent.status === 'running')
    const children = childrenMap.get(agent.id) || []

    const StatusIcon = agent.status === 'done' ? CircleCheck
        : agent.status === 'failed' ? CircleX
        : Loader2

    return (
        <div style={{ marginLeft: depth * 16 }}>
            <button
                type="button"
                onClick={() => setExpanded(!expanded)}
                className="flex items-center gap-2 py-1 w-full text-left hover:bg-muted/50 rounded px-1 transition-colors"
            >
                <StatusIcon className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    agent.status === 'done' && 'text-green-600',
                    agent.status === 'failed' && 'text-destructive',
                    agent.status === 'running' && 'text-blue-600 animate-spin',
                )} />
                <span className="text-xs font-medium truncate max-w-xs">
                    {agent.prompt.length > 60 ? agent.prompt.slice(0, 60) + '...' : agent.prompt}
                </span>
                {children.length > 0 && (
                    <Badge variant="outline" className="text-[10px] px-1 py-0">
                        {children.length} 子任务
                    </Badge>
                )}
                {expanded
                    ? <ChevronDown className="h-3 w-3 text-muted-foreground ml-auto" />
                    : <ChevronRight className="h-3 w-3 text-muted-foreground ml-auto" />
                }
            </button>

            {expanded && (
                <div className="ml-4 border-l pl-3 mt-1">
                    {agent.result ? (
                        <div className="text-xs text-muted-foreground bg-muted p-2 rounded mb-1 max-h-32 overflow-auto">
                            {agent.result.length > 300
                                ? agent.result.slice(0, 300) + '...'
                                : agent.result
                            }
                        </div>
                    ) : agent.status === 'running' ? (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground py-1">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            执行中...
                        </div>
                    ) : null}

                    {children.map(child => (
                        <AgentNodeView
                            key={child.id}
                            agent={child}
                            childrenMap={childrenMap}
                            depth={depth + 1}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}
