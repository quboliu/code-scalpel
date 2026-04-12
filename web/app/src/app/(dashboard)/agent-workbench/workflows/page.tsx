'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronDown, ChevronRight, FileText, GitBranch, Layers, Loader2 } from 'lucide-react'
import { api, type CardDeck, type DocumentExtractionWorkflow } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'

export default function WorkflowsPage() {
    const { t } = useI18n()
    const [expanded, setExpanded] = useState<Set<string>>(new Set())

    const { data: builtinNames } = useQuery({
        queryKey: ['workbench-builtin-workflows'],
        queryFn: () => api.agent.strategies(),
    })

    const { data: decksData } = useQuery({
        queryKey: ['workbench-deck-workflows'],
        queryFn: () => api.agent.listCardDecks(),
    })

    const { data: docExtractData } = useQuery({
        queryKey: ['workbench-doc-extraction-workflows'],
        queryFn: () => api.documents.listExtractionWorkflows(),
    })
    const docExtractWorkflows = docExtractData?.workflows ?? []

    const builtins = builtinNames?.strategies ?? []
    const deckWorkflows = (decksData?.card_decks ?? []).filter(
        (d: CardDeck) => d.execution_mode === 'strategy'
    )

    const toggle = (name: string) => {
        setExpanded(prev => {
            const next = new Set(prev)
            next.has(name) ? next.delete(name) : next.add(name)
            return next
        })
    }

    return (
        <div className="space-y-8">
            <p className="text-xs text-muted-foreground">
                工作流是固定步骤的多工具编排流程，按预定义顺序依次执行工具调用，最终汇总生成报告。
            </p>

            {/* Built-in workflows (formerly "builtin strategies") */}
            <div>
                <h2 className="text-sm font-medium text-foreground mb-3 flex items-center gap-2">
                    <Layers className="h-4 w-4 text-amber-500" />
                    内置工作流 ({builtins.length})
                </h2>
                <div className="space-y-2">
                    {builtins.map(name => (
                        <BuiltinWorkflowCard key={name} name={name} expanded={expanded.has(name)} onToggle={() => toggle(name)} />
                    ))}
                </div>
            </div>

            {/* Document analysis agents (bound to a Document, triggered from doc edit page) */}
            {docExtractWorkflows.length > 0 && (
                <div>
                    <h2 className="text-sm font-medium text-foreground mb-3 flex items-center gap-2">
                        <FileText className="h-4 w-4 text-emerald-500" />
                        文档抽取工作流 ({docExtractWorkflows.length})
                    </h2>
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {docExtractWorkflows.map((wf: DocumentExtractionWorkflow) => (
                            <DocExtractionWorkflowCard key={wf.slug} workflow={wf} />
                        ))}
                    </div>
                    <p className="mt-2 text-[11px] text-muted-foreground/60">
                        在「文档集」中打开任意文档，从右侧「附属资料」抽屉里点击「运行 agent」即可触发对应工作流。
                    </p>
                </div>
            )}

            {/* User/system card deck workflows */}
            {deckWorkflows.length > 0 && (
                <div>
                    <h2 className="text-sm font-medium text-foreground mb-3 flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-blue-500" />
                        自定义工作流 ({deckWorkflows.length})
                    </h2>
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {deckWorkflows.map((wf) => (
                            <DeckWorkflowCard key={wf.id} workflow={wf} />
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}

function BuiltinWorkflowCard({ name, expanded, onToggle }: { name: string; expanded: boolean; onToggle: () => void }) {
    const { data, isLoading } = useQuery({
        queryKey: ['workbench-workflow-detail', name],
        queryFn: () => api.agent.getStrategy(name),
        enabled: expanded,
    })

    return (
        <Card>
            <div className="flex items-center gap-3 p-4 cursor-pointer hover:bg-muted/30 transition-colors" onClick={onToggle}>
                {expanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                <span className="font-mono text-sm font-medium">{name}</span>
                <Badge variant="secondary" className="text-[10px]">内置</Badge>
                {data && <span className="text-xs text-muted-foreground">— {data.description}</span>}
            </div>
            {expanded && (
                <CardContent className="pt-0 pb-4 px-4">
                    {isLoading ? (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                            <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                        </div>
                    ) : data ? (
                        <div className="space-y-3">
                            <p className="text-sm text-muted-foreground">{data.description}</p>
                            <div>
                                <h4 className="text-xs font-medium text-foreground mb-2">步骤 ({data.steps?.length ?? 0})</h4>
                                <div className="space-y-1 ml-2">
                                    {data.steps?.map((step, i) => (
                                        <div key={i} className="flex items-start gap-2">
                                            <div className="flex flex-col items-center">
                                                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-100 text-amber-600 text-[10px] font-bold shrink-0">
                                                    {i + 1}
                                                </div>
                                                {i < (data.steps?.length ?? 0) - 1 && <div className="w-px h-4 bg-border" />}
                                            </div>
                                            <div className="min-w-0 pb-1">
                                                <code className="text-xs font-mono text-foreground">{step.tool_name}</code>
                                                <p className="text-[11px] text-muted-foreground">{step.description}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            {data.synthesis_prompt && (
                                <div>
                                    <h4 className="text-xs font-medium text-foreground mb-2">汇总提示词</h4>
                                    <pre className="text-[11px] text-muted-foreground bg-muted/50 rounded-md p-3 overflow-x-auto whitespace-pre-wrap">{data.synthesis_prompt}</pre>
                                </div>
                            )}
                        </div>
                    ) : null}
                </CardContent>
            )}
        </Card>
    )
}

function DeckWorkflowCard({ workflow }: { workflow: CardDeck }) {
    const steps = (() => {
        try { return JSON.parse(workflow.steps || '[]') as Array<{ tool_name: string; description: string }> }
        catch { return [] }
    })()

    return (
        <Card className="overflow-hidden">
            <CardContent className="p-4 space-y-3">
                <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-foreground">{workflow.name}</span>
                    <Badge variant="outline" className="text-[10px]">{workflow.category}</Badge>
                    {workflow.visibility === 'system' && (
                        <Badge variant="secondary" className="text-[10px]">system</Badge>
                    )}
                </div>
                {workflow.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2">{workflow.description}</p>
                )}
                {steps.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                        {steps.map((step, i) => (
                            <span key={i} className="contents">
                                <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                                    {step.tool_name}
                                </span>
                                {i < steps.length - 1 && (
                                    <ArrowRight className="h-3 w-3 text-muted-foreground/40 shrink-0" />
                                )}
                            </span>
                        ))}
                    </div>
                )}
                <div className="flex gap-3 text-[11px] text-muted-foreground pt-1 border-t border-border/30">
                    <span>{steps.length} 步骤</span>
                    <span>格式: {workflow.output_format === 'artifact' ? '制品' : '报告'}</span>
                </div>
            </CardContent>
        </Card>
    )
}

function DocExtractionWorkflowCard({ workflow }: { workflow: DocumentExtractionWorkflow }) {
    const [open, setOpen] = useState(false)
    return (
        <Card className="border-emerald-500/20 hover:border-emerald-500/40 transition-colors">
            <CardContent className="p-4 space-y-2">
                <div className="flex items-center gap-2">
                    <span className="text-base">{workflow.icon}</span>
                    <span className="font-medium text-sm text-foreground">{workflow.name}</span>
                    <Badge variant="outline" className="text-[10px]">document</Badge>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">{workflow.description}</p>
                <div className="flex flex-wrap items-center gap-1">
                    {workflow.output_shape.map((s) => (
                        <span key={s} className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                            {s}
                        </span>
                    ))}
                </div>
                <div className="flex items-center gap-3 pt-1 border-t border-border/30 text-[11px] text-muted-foreground">
                    <span>引擎: {workflow.llm_provider || 'stub'}{workflow.llm_model ? ` / ${workflow.llm_model}` : ''}</span>
                    <button
                        onClick={() => setOpen((v) => !v)}
                        className="ml-auto inline-flex items-center gap-0.5 text-foreground hover:underline"
                    >
                        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        prompt
                    </button>
                </div>
                {open && (
                    <pre className="mt-1 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-muted/40 p-2 text-[11px] leading-4 text-muted-foreground">
                        {workflow.system_prompt}
                    </pre>
                )}
            </CardContent>
        </Card>
    )
}
