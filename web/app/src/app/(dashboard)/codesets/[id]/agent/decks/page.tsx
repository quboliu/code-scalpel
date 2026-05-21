'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    ArrowLeft,
    Copy,
    Layers,
    Pencil,
    Plus,
    Sparkles,
    Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type Skill } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { SkillEditor, parseSteps } from '@/components/skills/skill-editor'

export default function DeckManagerPage() {
    const { t } = useI18n()
    const params = useParams()
    const router = useRouter()
    const projectId = params.id as string
    const queryClient = useQueryClient()

    const [editingDeck, setEditingDeck] = useState<Skill | null>(null)
    const [isCreating, setIsCreating] = useState(false)

    const { data: decksData, isLoading } = useQuery({
        queryKey: ['skills'],
        queryFn: () => api.agent.listSkills(),
    })
    const decks = decksData?.skills || []

    const { data: toolsData } = useQuery({
        queryKey: ['agent-tools'],
        queryFn: () => api.agent.listTools(),
    })
    const availableTools = toolsData?.tools || []

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.agent.deleteSkill(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['skills'] })
            toast.success(t('agent.deckDeleted'))
        },
    })

    const copyMutation = useMutation({
        mutationFn: ({ id, name }: { id: string; name: string }) =>
            api.agent.copySkill(id, { name }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['skills'] })
            toast.success(t('agent.deckCopied'))
        },
    })

    const systemDecks = decks.filter(d => d.visibility === 'system')
    const customDecks = decks.filter(d => d.visibility !== 'system')

    const handleEdit = (deck: Skill) => {
        if (deck.visibility === 'system') {
            toast.error(t('agent.cannotEditSystem'))
            return
        }
        setEditingDeck(deck)
    }

    const handleCopy = (deck: Skill) => {
        const newName = `${deck.name} (Copy)`
        copyMutation.mutate({ id: deck.id, name: newName })
    }

    const handleDelete = (deck: Skill) => {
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
                <SkillEditor
                    skill={editingDeck}
                    availableTools={availableTools}
                    onSave={() => {
                        setEditingDeck(null)
                        setIsCreating(false)
                        queryClient.invalidateQueries({ queryKey: ['skills'] })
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
    deck: Skill; t: (key: string) => string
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
