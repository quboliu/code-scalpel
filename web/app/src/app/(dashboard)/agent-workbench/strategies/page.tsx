'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Loader2, Wrench, Layers } from 'lucide-react'
import { api, AgentStrategyDetail, CardDeck } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'

export default function StrategiesPage() {
    const { t } = useI18n()
    const [expanded, setExpanded] = useState<Set<string>>(new Set())

    const { data: names } = useQuery({
        queryKey: ['workbench-strategy-names'],
        queryFn: () => api.agent.strategies(),
    })

    const { data: decksData } = useQuery({
        queryKey: ['workbench-decks'],
        queryFn: () => api.agent.listCardDecks(),
    })

    const strategyNames = names?.strategies ?? []
    const decks = decksData?.card_decks ?? []

    const toggle = (name: string) => {
        setExpanded(prev => {
            const next = new Set(prev)
            next.has(name) ? next.delete(name) : next.add(name)
            return next
        })
    }

    return (
        <div className="space-y-6">
            {/* Built-in Strategies */}
            <div>
                <h2 className="text-sm font-medium text-foreground mb-3 flex items-center gap-2">
                    <Layers className="h-4 w-4 text-amber-500" />
                    {t('workbench.strategies.builtin')} ({strategyNames.length})
                </h2>
                <div className="space-y-2">
                    {strategyNames.map(name => (
                        <StrategyCard key={name} name={name} expanded={expanded.has(name)} onToggle={() => toggle(name)} />
                    ))}
                </div>
            </div>

            {/* Card Decks */}
            <div>
                <h2 className="text-sm font-medium text-foreground mb-3 flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-blue-500" />
                    {t('workbench.strategies.cardDecks')} ({decks.length})
                </h2>
                {decks.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">No card decks.</p>
                ) : (
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {decks.map(deck => (
                            <Card key={deck.id} className="overflow-hidden">
                                <CardContent className="p-4">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="font-medium text-sm">{deck.name}</span>
                                        <Badge variant="outline" className="text-[10px]">{deck.execution_mode || 'strategy'}</Badge>
                                    </div>
                                    <p className="text-xs text-muted-foreground line-clamp-2 mb-2">{deck.description}</p>
                                    <div className="flex gap-3 text-[11px] text-muted-foreground">
                                        <span>Category: {deck.category || 'custom'}</span>
                                        {deck.steps && <span>Steps: {JSON.parse(deck.steps || '[]').length}</span>}
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

function StrategyCard({ name, expanded, onToggle }: { name: string; expanded: boolean; onToggle: () => void }) {
    const { t } = useI18n()
    const { data, isLoading } = useQuery({
        queryKey: ['workbench-strategy', name],
        queryFn: () => api.agent.getStrategy(name),
        enabled: expanded,
    })

    return (
        <Card>
            <div className="flex items-center gap-3 p-4 cursor-pointer hover:bg-muted/30 transition-colors" onClick={onToggle}>
                {expanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                <span className="font-mono text-sm font-medium">{name}</span>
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
                            {/* Step timeline */}
                            <div>
                                <h4 className="text-xs font-medium text-foreground mb-2">{t('workbench.strategies.steps')} ({data.steps?.length ?? 0})</h4>
                                <div className="space-y-1 ml-2">
                                    {data.steps?.map((step, i) => (
                                        <div key={i} className="flex items-start gap-2">
                                            <div className="flex flex-col items-center">
                                                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-blue-600 text-[10px] font-bold shrink-0">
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
                            {/* Synthesis Prompt */}
                            {data.synthesis_prompt && (
                                <div>
                                    <h4 className="text-xs font-medium text-foreground mb-2">Synthesis Prompt</h4>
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
