'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { DocCanvas, type CanvasViewMode } from '@/components/doc-workbench/DocCanvas'
import { BoundDocumentsDrawer } from './BoundDocumentsDrawer'
import { ParadigmAiRail } from './ParadigmAiRail'
import { ParadigmWorkbenchHeader } from './ParadigmWorkbenchHeader'
import {
    PARADIGM_SCHEMA_VERSION,
    createEmptyParadigmMarkdown,
    errorMessage,
    sortVersions,
    versionMarkdown,
} from './paradigmMarkdown'

export function ParadigmWorkbench({
    templateId,
    onBack,
    onOpenWorkbench,
}: {
    templateId: string | null
    onBack: () => void
    onOpenWorkbench: (templateId: string | null) => void
}) {
    const router = useRouter()
    const queryClient = useQueryClient()
    const initialized = useRef(false)
    const [name, setName] = useState('')
    const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)
    const [draftMarkdown, setDraftMarkdown] = useState(() => createEmptyParadigmMarkdown())
    const [baselineMarkdown, setBaselineMarkdown] = useState(() => createEmptyParadigmMarkdown())
    const [mode, setMode] = useState<CanvasViewMode>('live')
    const [review, setReview] = useState<{ original: string; proposed: string } | null>(null)
    const [railOpen, setRailOpen] = useState(true)
    const [boundDrawerOpen, setBoundDrawerOpen] = useState(false)
    const [setDefaultOnSave, setSetDefaultOnSave] = useState(true)

    const paradigmsQuery = useQuery({
        queryKey: ['doc-creation-paradigms'],
        queryFn: () => api.docCreation.paradigms.list(),
    })
    const detailQuery = useQuery({
        enabled: Boolean(templateId),
        queryKey: ['doc-creation-paradigm', templateId],
        queryFn: () => api.docCreation.paradigms.get(templateId!),
    })
    const boundDocumentsQuery = useQuery({
        enabled: Boolean(templateId),
        queryKey: ['doc-creation-paradigm-documents', templateId],
        queryFn: () => api.docCreation.paradigms.listDocuments(templateId!),
    })

    const versions = useMemo(() => sortVersions(detailQuery.data?.versions ?? []), [detailQuery.data?.versions])
    const template = detailQuery.data?.template ?? null
    const isNew = !templateId
    const dirty = isNew ? Boolean(name.trim()) || draftMarkdown !== baselineMarkdown : draftMarkdown !== baselineMarkdown
    const boundCount = boundDocumentsQuery.data?.total ?? boundDocumentsQuery.data?.documents.length ?? 0
    const title = name.trim() || template?.name || '未命名范式'

    useEffect(() => {
        if (initialized.current) return
        if (!templateId) {
            const empty = createEmptyParadigmMarkdown()
            setName('')
            setDraftMarkdown(empty)
            setBaselineMarkdown(empty)
            setSelectedVersionId(null)
            initialized.current = true
            return
        }
        if (!detailQuery.data) return
        const defaultVersion =
            versions.find((version) => version.id === detailQuery.data.template.default_version_id) ?? versions[0] ?? null
        const markdown = versionMarkdown(defaultVersion, detailQuery.data.template.name)
        setName(detailQuery.data.template.name)
        setDraftMarkdown(markdown)
        setBaselineMarkdown(markdown)
        setSelectedVersionId(defaultVersion?.id ?? null)
        initialized.current = true
    }, [detailQuery.data, templateId, versions])

    const refresh = async (id?: string | null) => {
        await queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigms'] })
        if (id) {
            await queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigm', id] })
            await queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigm-documents', id] })
            await queryClient.invalidateQueries({ queryKey: ['document-template-binding'] })
        }
    }

    const saveMutation = useMutation({
        mutationFn: async () => {
            const trimmedName = title.trim()
            if (!trimmedName) throw new Error('请先填写范式名称')
            if (!templateId) {
                return api.docCreation.paradigms.create({
                    name: trimmedName,
                    body_markdown: draftMarkdown,
                    schema_version: PARADIGM_SCHEMA_VERSION,
                })
            }
            return api.docCreation.paradigms.createVersion(templateId, {
                body_markdown: draftMarkdown,
                schema_version: PARADIGM_SCHEMA_VERSION,
                set_default: setDefaultOnSave,
            })
        },
        onSuccess: async (detail) => {
            const nextVersion = sortVersions(detail.versions)[0] ?? null
            const nextMarkdown = versionMarkdown(nextVersion, detail.template.name)
            setName(detail.template.name)
            setDraftMarkdown(nextMarkdown)
            setBaselineMarkdown(nextMarkdown)
            setSelectedVersionId(nextVersion?.id ?? null)
            setReview(null)
            await refresh(detail.template.id)
            toast.success(templateId ? '新版本已保存' : '范式已创建')
            if (!templateId) onOpenWorkbench(detail.template.id)
        },
        onError: (error) => toast.error(errorMessage(error, '保存范式失败')),
    })

    const setDefaultMutation = useMutation({
        mutationFn: (versionId: string) => {
            if (!templateId) throw new Error('新范式尚未落库')
            return api.docCreation.paradigms.setDefaultVersion(templateId, versionId)
        },
        onSuccess: async () => {
            await refresh(templateId)
            toast.success('默认版本已更新')
        },
        onError: (error) => toast.error(errorMessage(error, '设置默认版本失败')),
    })

    const confirmDiscard = () => !dirty || confirm('当前范式有未保存改动，确定继续？')

    const switchVersion = (versionId: string) => {
        const next = versions.find((version) => version.id === versionId)
        if (!next || !confirmDiscard()) return
        const markdown = versionMarkdown(next, template?.name ?? name)
        setSelectedVersionId(next.id)
        setDraftMarkdown(markdown)
        setBaselineMarkdown(markdown)
        setReview(null)
        setMode('live')
    }

    const openTemplate = (nextTemplateId: string | null) => {
        if (!confirmDiscard()) return
        onOpenWorkbench(nextTemplateId)
    }

    const acceptCandidate = () => {
        if (!review) return
        setDraftMarkdown(review.proposed)
        setReview(null)
        setMode('live')
    }

    const goBack = () => {
        if (!confirmDiscard()) return
        onBack()
    }

    if (templateId && detailQuery.isLoading && !initialized.current) {
        return (
            <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-white">
                <div className="flex h-12 shrink-0 items-center justify-between border-b border-black/[0.08] px-4">
                    <Skeleton className="h-7 w-48 rounded-md" />
                    <Skeleton className="h-7 w-24 rounded-md" />
                </div>
                <div className="flex min-h-0 flex-1">
                    <main className="min-w-0 flex-1 p-6">
                        <Skeleton className="h-full min-h-[520px] rounded-xl" />
                    </main>
                    <aside className="w-[360px] border-l border-black/[0.08] bg-[#fcfcfb] p-4">
                        <Skeleton className="h-full rounded-xl" />
                    </aside>
                </div>
            </div>
        )
    }

    return (
        <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-white">
            <ParadigmWorkbenchHeader
                title={title}
                isNew={isNew}
                name={name}
                onNameChange={setName}
                dirty={dirty}
                savePending={saveMutation.isPending}
                onBack={goBack}
                paradigms={paradigmsQuery.data?.paradigms ?? []}
                templateId={templateId}
                onOpenTemplate={openTemplate}
                versions={versions}
                selectedVersionId={selectedVersionId}
                onSwitchVersion={switchVersion}
                defaultVersionId={template?.default_version_id}
                onSetDefault={(versionId) => setDefaultMutation.mutate(versionId)}
                settingDefault={setDefaultMutation.isPending}
                boundCount={boundCount}
                onOpenBoundDrawer={() => setBoundDrawerOpen(true)}
                setDefaultOnSave={setDefaultOnSave}
                onSetDefaultOnSaveChange={setSetDefaultOnSave}
                onSave={() => saveMutation.mutate()}
                railOpen={railOpen}
                onToggleRail={() => setRailOpen((value) => !value)}
            />

            <div className="flex min-h-0 flex-1">
                <main className="min-w-0 flex-1">
                    <DocCanvas
                        value={draftMarkdown}
                        onChange={setDraftMarkdown}
                        mode={mode}
                        onModeChange={setMode}
                        review={review}
                    />
                </main>

                {railOpen ? (
                    <aside className="flex w-[360px] shrink-0 flex-col border-l border-black/[0.08] bg-[#fcfcfb]">
                        <ParadigmAiRail
                            currentMarkdown={draftMarkdown}
                            hasCandidate={Boolean(review)}
                            onCandidate={(candidateMarkdown) =>
                                setReview({ original: draftMarkdown, proposed: candidateMarkdown })
                            }
                            onAcceptCandidate={acceptCandidate}
                            onDiscardCandidate={() => setReview(null)}
                        />
                    </aside>
                ) : null}
            </div>

            <BoundDocumentsDrawer
                open={boundDrawerOpen}
                documents={boundDocumentsQuery.data?.documents ?? []}
                isLoading={boundDocumentsQuery.isLoading}
                onClose={() => setBoundDrawerOpen(false)}
                onOpenDocument={(id) => router.push(`/doc-collections/${id}`)}
            />
        </div>
    )
}
