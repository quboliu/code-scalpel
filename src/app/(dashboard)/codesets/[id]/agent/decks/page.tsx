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
import { Button } from '@/components/ui/button'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { SkillEditor, parseSteps } from '@/components/skills/skill-editor'

export default function DeckManagerPage() {
    const { t, locale } = useI18n()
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

    const systemDecks = decks.filter(d => !d.owner_id)
    const customDecks = decks.filter(d => !!d.owner_id)

    const handleEdit = (deck: Skill) => {
        if (!deck.owner_id) {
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
        if (!deck.owner_id) return
        if (!confirm(t('agent.confirmDelete'))) return
        deleteMutation.mutate(deck.id)
    }

    const handleCreate = () => {
        setIsCreating(true)
        setEditingDeck(null)
    }

    const deckCount = `${decks.length} ${locale === 'zh' ? '个卡组' : 'decks'}`

    if (isLoading) {
        return (
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
                <div className="space-y-5">
                    <div className="space-y-3 border-b border-black/[0.06] pb-4">
                        <div className="h-4 w-28 animate-pulse rounded bg-neutral-100" />
                        <div className="h-8 w-64 max-w-full animate-pulse rounded bg-neutral-100" />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <CardSkeleton key={i} className="h-[148px]" />
                        ))}
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
            <div className="space-y-6">
                <PageHeader
                    title={
                        <span className="inline-flex items-center gap-2">
                            <Layers className="h-6 w-6" />
                            {t('agent.deckManager')}
                        </span>
                    }
                    count={deckCount}
                    action={
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => router.push(`/codesets/${projectId}/agent`)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-xs font-medium text-neutral-700 hover:text-neutral-950"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                {t('studio.backToAgent')}
                            </button>
                            <Button onClick={handleCreate} size="sm" className="gap-1.5 rounded-full px-3.5">
                                <Plus className="h-4 w-4" />
                                {t('agent.createDeck')}
                            </Button>
                        </div>
                    }
                />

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
                    <h3 className="mb-3 text-sm font-semibold text-neutral-950">{t('agent.myDecks')}</h3>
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
                <h3 className="mb-3 text-sm font-semibold text-neutral-950">{t('agent.systemDecks')}</h3>
                {systemDecks.length === 0 && customDecks.length === 0 ? (
                    <EmptyState
                        icon={<Layers className="h-10 w-10" />}
                        title={locale === 'zh' ? '暂无卡组' : 'No decks yet'}
                        action={
                            <Button onClick={handleCreate} size="sm" className="gap-1.5 rounded-full px-3.5">
                                <Plus className="h-4 w-4" />
                                {t('agent.createDeck')}
                            </Button>
                        }
                    />
                ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {systemDecks.map(deck => (
                            <DeckCard key={deck.id} deck={deck} t={t}
                                onEdit={() => handleEdit(deck)}
                                onCopy={() => handleCopy(deck)}
                                onRun={() => router.push(`/codesets/${projectId}/agent?deck=${deck.slug}`)}
                            />
                        ))}
                    </div>
                )}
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
    const isSystem = !deck.owner_id

    return (
        <div className="group rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm transition-colors hover:border-black/15 hover:bg-neutral-50">
            <div className="mb-2 flex items-start justify-between">
                <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-neutral-500" />
                    <Tag label={deck.category} variant="category" value={deck.category} />
                    <Tag label={deck.execution_mode === 'freeform' ? 'Freeform' : `${steps.length} steps`} variant="neutral" />
                </div>
                {isSystem && <Tag label="System" variant="neutral" />}
            </div>
            <p className="mb-1 text-sm font-medium text-neutral-950">{deck.name}</p>
            <p className="mb-3 line-clamp-2 text-xs text-neutral-500">{deck.description}</p>
            <div className="flex items-center gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                {onRun && (
                    <Button variant="outline" size="sm" className="h-7 rounded-full text-xs" onClick={onRun}>Run</Button>
                )}
                {onEdit && (
                    <Button variant="ghost" size="sm" className="h-7 w-7 rounded-full p-0" onClick={onEdit}>
                        <Pencil className="h-3.5 w-3.5" />
                    </Button>
                )}
                {onCopy && (
                    <Button variant="ghost" size="sm" className="h-7 w-7 rounded-full p-0" onClick={onCopy}>
                        <Copy className="h-3.5 w-3.5" />
                    </Button>
                )}
                {onDelete && !isSystem && (
                    <Button variant="ghost" size="sm" className="h-7 w-7 rounded-full p-0 text-destructive" onClick={onDelete}>
                        <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                )}
            </div>
        </div>
    )
}
