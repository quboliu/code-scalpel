'use client'

import { CodeEditorPanel } from '@/app/(dashboard)/workbench/draw/components/CodeEditorPanel'
import { SpaceFileKind } from '../../_lib/file-kind'

import { CsvEditor } from '../editors/CsvEditor'
import { DiagramEditor } from '../editors/DiagramEditor'
import { ImageViewer } from '../editors/ImageViewer'
import { MarkdownEditor } from '../editors/MarkdownEditor'
import type { SpaceCollabHandle } from '../../_hooks/use-space-collab'

interface SpaceFileState {
    contentData?: {
        content: string
    }
    item?: {
        id?: string
        file_kind?: SpaceFileKind
        mime_type?: string
        extension?: string
        name?: string
    }
    isLoading: boolean
    error?: unknown
    draft: string
    setDraft: (value: string) => void
}

interface SpaceEditorHostProps {
    projectId: string
    path: string
    fileKind: SpaceFileKind
    fileState: SpaceFileState
    markdownMode: 'split' | 'live' | 'read'
    csvMode: 'text' | 'grid'
    collab?: SpaceCollabHandle
}

export function SpaceEditorHost({ projectId, path, fileKind, fileState, markdownMode, csvMode, collab }: SpaceEditorHostProps) {
    const content = fileState.contentData?.content ?? ''
    const draft = fileState.draft
    const item = fileState.item

    if (fileKind === 'markdown') {
        return (
            <MarkdownEditor
                projectId={projectId}
                path={path}
                content={content}
                draft={draft}
                setDraft={fileState.setDraft}
                mode={markdownMode}
                collab={collab}
            />
        )
    }

    if (fileKind === 'csv') {
        // key={path} 强制切文件时 remount CsvGrid：
        // 避免 200ms debounce 窗口内 pendingFlushRef=true 拦截新 path 的 draft，
        // 又把旧文件序列化结果写到新文件（agy review 2025-05 抓到的竞态）。
        return <CsvEditor key={path} draft={draft} setDraft={fileState.setDraft} mode={csvMode} />
    }

    if (fileKind === 'drawio' || fileKind === 'excalidraw' || fileKind === 'd2') {
        return (
            <DiagramEditor
                projectId={projectId}
                path={path}
                fileKind={fileKind}
                content={content}
                draft={draft}
                setDraft={fileState.setDraft}
                itemId={item?.id}
            />
        )
    }

    if (fileKind === 'image' || fileKind === 'svg') {
        return (
            <ImageViewer
                fileKind={fileKind}
                mimeType={item?.mime_type}
                extension={item?.extension}
                content={content}
                name={item?.name ?? path}
            />
        )
    }

    if (fileKind === 'graphviz') {
        return <CodeEditorPanel value={draft} language='dot' onChange={fileState.setDraft} />
    }

    return <pre className='p-4 text-xs'>{content}</pre>
}
