'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    ArrowLeft,
    ChevronDown,
    ChevronUp,
    Copy,
    Layers,
    Pencil,
    Plus,
    Sparkles,
    Trash2,
    X,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type CardDeck, type StrategyStep, type ToolInfo } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'

function parseSteps(deck: CardDeck): StrategyStep[] {
    try { return JSON.parse(deck.steps || '[]') } catch { return [] }
}

function parseTools(deck: CardDeck): string[] {
    try { return JSON.parse(deck.allowed_tools || '[]') } catch { return [] }
}

export default function DeckManagerPage() {
    const { t } = useI18n()
    const params = useParams()
    const router = useRouter()
    const projectId = params.id as string
    const queryClient = useQueryClient()

    const [editingDeck, setEditingDeck] = useState<CardDeck | null>(null)
    const [isCreating, setIsCreating] = useState(false)

    const { data: decksData, isLoading } = useQuery({
        queryKey: ['card-decks'],
        queryFn: () => api.agent.listCardDecks(),
    })
    const decks = decksData?.card_decks || []

    const { data: toolsData } = useQuery({
        queryKey: ['agent-tools'],
        queryFn: () => api.agent.listTools(),
    })
    const availableTools = toolsData?.tools || []

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.agent.deleteCardDeck(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['card-decks'] })
            toast.success(t('agent.deckDeleted'))
        },
    })

    const copyMutation = useMutation({
        mutationFn: ({ id, name }: { id: string; name: string }) =>
            api.agent.copyCardDeck(id, { name }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['card-decks'] })
            toast.success(t('agent.deckCopied'))
        },
    })

    const systemDecks = decks.filter(d => d.visibility === 'system')
    const customDecks = decks.filter(d => d.visibility !== 'system')

    const handleEdit = (deck: CardDeck) => {
        if (deck.visibility === 'system') {
            toast.error(t('agent.cannotEditSystem'))
            return
        }
        setEditingDeck(deck)
    }

    const handleCopy = (deck: CardDeck) => {
        const newName = `${deck.name} (Copy)`
        copyMutation.mutate({ id: deck.id, name: newName })
    }

    const handleDelete = (deck: CardDeck) => {
        if (deck.visibility === 'system') return
        if (!confirm(t('agent.confirmDelete'))) return
        deleteMutation.mutate(deck.id)
    }

    const handleCreate = () => {
        setIsCreating(true)
        setEditingDeck(null)
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <button onClick={() => router.push(`/codesets/${projectId}/agent`)} className="text-muted-foreground hover:text-foreground">
                        <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div>
                        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                            <Layers className="h-5 w-5" />
                            {t('agent.deckManager')}
                        </h2>
                    </div>
                </div>
                <Button onClick={handleCreate} className="gap-2">
                    <Plus className="h-4 w-4" />
                    {t('agent.createDeck')}
                </Button>
            </div>

            {/* Editor */}
            {(editingDeck || isCreating) && (
                <DeckEditor
                    deck={editingDeck}
                    availableTools={availableTools}
                    t={t}
                    onSave={() => {
                        setEditingDeck(null)
                        setIsCreating(false)
                        queryClient.invalidateQueries({ queryKey: ['card-decks'] })
                    }}
                    onCancel={() => { setEditingDeck(null); setIsCreating(false) }}
                />
            )}

            {/* Custom Decks */}
            {customDecks.length > 0 && (
                <div>
                    <h3 className="mb-3 text-sm font-medium text-foreground">{t('agent.myDecks')}</h3>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {customDecks.map(deck => (
                            <DeckCard key={deck.id} deck={deck} t={t}
                                onEdit={() => handleEdit(deck)}
                                onCopy={() => handleCopy(deck)}
                                onDelete={() => handleDelete(deck)}
                                onRun={() => router.push(`/codesets/${projectId}/agent?deck=${deck.slug}`)}
                            />
                        ))}
                    </div>
                </div>
            )}

            {/* System Decks */}
            <div>
                <h3 className="mb-3 text-sm font-medium text-foreground">{t('agent.systemDecks')}</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {systemDecks.map(deck => (
                        <DeckCard key={deck.id} deck={deck} t={t}
                            onEdit={() => handleEdit(deck)}
                            onCopy={() => handleCopy(deck)}
                            onRun={() => router.push(`/codesets/${projectId}/agent?deck=${deck.slug}`)}
                        />
                    ))}
                </div>
            </div>
        </div>
    )
}

function DeckCard({ deck, t, onEdit, onCopy, onDelete, onRun }: {
    deck: CardDeck; t: (key: string) => string
    onEdit?: () => void; onCopy?: () => void; onDelete?: () => void; onRun?: () => void
}) {
    const steps = parseSteps(deck)
    const isSystem = deck.visibility === 'system'

    const categoryColors: Record<string, string> = {
        analysis: 'bg-blue-100 text-blue-700',
        generation: 'bg-emerald-100 text-emerald-700',
        custom: 'bg-purple-100 text-purple-700',
    }

    return (
        <Card className="group">
            <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-muted-foreground" />
                        <Badge variant="outline" className={cn('text-[10px]', categoryColors[deck.category] || '')}>
                            {deck.category}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                            {deck.execution_mode === 'freeform' ? 'Freeform' : `${steps.length} steps`}
                        </Badge>
                    </div>
                    {isSystem && <Badge variant="outline" className="text-[10px]">System</Badge>}
                </div>
                <p className="text-sm font-medium text-foreground mb-1">{deck.name}</p>
                <p className="text-xs text-muted-foreground line-clamp-2 mb-3">{deck.description}</p>
                <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    {onRun && (
                        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={onRun}>Run</Button>
                    )}
                    {onEdit && (
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onEdit}>
                            <Pencil className="h-3.5 w-3.5" />
                        </Button>
                    )}
                    {onCopy && (
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onCopy}>
                            <Copy className="h-3.5 w-3.5" />
                        </Button>
                    )}
                    {onDelete && !isSystem && (
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive" onClick={onDelete}>
                            <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}

function DeckEditor({ deck, availableTools, t, onSave, onCancel }: {
    deck: CardDeck | null; availableTools: ToolInfo[]; t: (key: string) => string
    onSave: () => void; onCancel: () => void
}) {
    const isNew = !deck
    const [name, setName] = useState(deck?.name || '')
    const [description, setDescription] = useState(deck?.description || '')
    const [executionMode, setExecutionMode] = useState<string>(deck?.execution_mode || 'strategy')
    const [outputFormat, setOutputFormat] = useState<string>(deck?.output_format || 'markdown_report')
    const [synthesisPrompt, setSynthesisPrompt] = useState(deck?.synthesis_prompt || '')
    const [steps, setSteps] = useState<StrategyStep[]>(deck ? parseSteps(deck) : [])
    const [allowedTools, setAllowedTools] = useState<string[]>(deck ? parseTools(deck) : ['*'])

    const createMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => api.agent.createCardDeck(data as Parameters<typeof api.agent.createCardDeck>[0]),
        onSuccess: () => { toast.success(t('agent.deckSaved')); onSave() },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const updateMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => api.agent.updateCardDeck(deck!.id, data),
        onSuccess: () => { toast.success(t('agent.deckSaved')); onSave() },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const handleSave = () => {
        const data: Record<string, unknown> = {
            name,
            description,
            execution_mode: executionMode,
            output_format: outputFormat,
            synthesis_prompt: synthesisPrompt,
            steps,
            allowed_tools: allowedTools,
        }
        if (isNew) {
            createMutation.mutate(data)
        } else {
            updateMutation.mutate(data)
        }
    }

    const addStep = () => {
        setSteps([...steps, { tool_name: availableTools[0]?.name || '', description: '', args_template: '{"project_id":"{{project_id}}"}' }])
    }

    const removeStep = (index: number) => {
        setSteps(steps.filter((_, i) => i !== index))
    }

    const moveStep = (index: number, direction: -1 | 1) => {
        const newIndex = index + direction
        if (newIndex < 0 || newIndex >= steps.length) return
        const updated = [...steps]
        const [moved] = updated.splice(index, 1)
        updated.splice(newIndex, 0, moved)
        setSteps(updated)
    }

    const updateStep = (index: number, field: keyof StrategyStep, value: string) => {
        const updated = [...steps]
        updated[index] = { ...updated[index], [field]: value }
        setSteps(updated)
    }

    return (
        <Card className="border-primary/30">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-base">{isNew ? t('agent.createDeck') : t('agent.editDeck')}</CardTitle>
                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onCancel}>
                    <X className="h-4 w-4" />
                </Button>
            </CardHeader>
            <CardContent className="space-y-4">
                {/* Basic Info */}
                <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                        <label className="text-xs font-medium text-muted-foreground">{t('agent.deckName')}</label>
                        <input value={name} onChange={e => setName(e.target.value)}
                            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm" />
                    </div>
                    <div>
                        <label className="text-xs font-medium text-muted-foreground">{t('agent.executionMode')}</label>
                        <select value={executionMode} onChange={e => setExecutionMode(e.target.value)}
                            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm">
                            <option value="strategy">{t('agent.strategyMode')}</option>
                            <option value="freeform">{t('agent.freeformMode')}</option>
                        </select>
                    </div>
                </div>

                <div>
                    <label className="text-xs font-medium text-muted-foreground">{t('agent.deckDescription')}</label>
                    <Textarea value={description} onChange={e => setDescription(e.target.value)}
                        className="mt-1 min-h-[60px]" />
                </div>

                {/* Output Format */}
                <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                        <label className="text-xs font-medium text-muted-foreground">{t('agent.outputFormat')}</label>
                        <select value={outputFormat} onChange={e => setOutputFormat(e.target.value)}
                            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm">
                            <option value="markdown_report">{t('agent.reportFormat')}</option>
                            <option value="artifact">{t('agent.artifactFormat')}</option>
                        </select>
                    </div>
                </div>

                {/* Steps (Strategy Mode) */}
                {executionMode === 'strategy' && (
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-medium text-muted-foreground">{t('agent.deckSteps')}</label>
                            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={addStep}>
                                <Plus className="h-3 w-3" /> {t('agent.addStep')}
                            </Button>
                        </div>
                        <div className="space-y-2">
                            {steps.map((step, i) => (
                                <div key={i} className="rounded-lg border border-border/60 p-3 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-muted-foreground font-mono w-5">#{i + 1}</span>
                                        <select value={step.tool_name}
                                            onChange={e => updateStep(i, 'tool_name', e.target.value)}
                                            className="flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs">
                                            {availableTools.map(tool => (
                                                <option key={tool.name} value={tool.name}>{tool.name}</option>
                                            ))}
                                        </select>
                                        <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => moveStep(i, -1)} disabled={i === 0}>
                                            <ChevronUp className="h-3 w-3" />
                                        </Button>
                                        <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => moveStep(i, 1)} disabled={i === steps.length - 1}>
                                            <ChevronDown className="h-3 w-3" />
                                        </Button>
                                        <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive" onClick={() => removeStep(i)}>
                                            <Trash2 className="h-3 w-3" />
                                        </Button>
                                    </div>
                                    <input value={step.description} onChange={e => updateStep(i, 'description', e.target.value)}
                                        placeholder="Step description..."
                                        className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs" />
                                    <Textarea value={step.args_template} onChange={e => updateStep(i, 'args_template', e.target.value)}
                                        placeholder='{"project_id":"{{project_id}}"}'
                                        className="min-h-[40px] font-mono text-xs" />
                                </div>
                            ))}
                        </div>
                        <p className="mt-2 text-[10px] text-muted-foreground">{t('agent.templateVariables')}</p>
                    </div>
                )}

                {/* Synthesis Prompt */}
                <div>
                    <label className="text-xs font-medium text-muted-foreground">{t('agent.deckSynthesis')}</label>
                    <Textarea value={synthesisPrompt} onChange={e => setSynthesisPrompt(e.target.value)}
                        className="mt-1 min-h-[80px]" placeholder="Instructions for the final synthesis step..." />
                </div>

                {/* Actions */}
                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
                    <Button onClick={handleSave} disabled={!name.trim()}
                        isLoading={createMutation.isPending || updateMutation.isPending}>
                        {isNew ? t('agent.createDeck') : t('agent.editDeck')}
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}
