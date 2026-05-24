'use client'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useRef } from 'react'
import { Plate, PlateContent, usePlateEditor } from '@udecode/plate-core/react'

import { MarkdownView } from '@/components/doc-collection/MarkdownView'

import {
    MARKDOWN_EDITOR_PLUGINS,
    createSpacePlateEditor,
    parseMarkdownToValue,
    valueToMarkdown,
} from '../../_lib/markdown'
import { MARKDOWN_COMPONENTS } from '../../_lib/markdown-components'
import type { SpaceCollabHandle } from '../../_hooks/use-space-collab'

const MonacoEditor = dynamic(() => import('@monaco-editor/react').then((m) => m.default), { ssr: false })

const MONACO_OPTIONS = {
    fontSize: 13,
    minimap: {
        enabled: false,
    },
    scrollBeyondLastLine: false,
    wordWrap: 'on',
    tabSize: 2,
    automaticLayout: true,
} as const

interface Props {
    projectId: string
    path: string
    content: string
    draft: string
    setDraft: (next: string) => void
    mode: 'split' | 'live' | 'read'
    readOnly?: boolean
    collab?: SpaceCollabHandle
    // task 202605241200-space-ux-polish (post-review): parent must signal
    // when the async fetch for the file's content is still in flight so the
    // Live editor doesn't mount with an empty initial value and then either
    //   (a) silently lose the user's keystrokes when content arrives + we
    //       remount on key change, or
    //   (b) display a permanently blank document if remount never fires.
    // SpaceEditorHost wires this in from use-space-file's isLoading.
    isLoading?: boolean
}

// 保留最小必要样式：容器布局与编辑光标处理；其余由 Things 主题接管。
const PLATE_STYLES = 'plate-editor min-h-[480px] w-full px-3 py-2 outline-none'

function CollabBadge({ collab }: { collab?: SpaceCollabHandle }) {
    if (!collab || collab.status === 'disabled') return null

    const hasProvider = Boolean(collab.provider)
    const label = hasProvider
        ? `👥 ${collab.peers.length} peers connected`
        : collab.status === 'error'
            ? '协作连接失败'
            : '协作连接中'

    return (
        <div className="pointer-events-none absolute right-3 top-3 z-10 rounded border border-border bg-background/95 px-2 py-1 text-xs text-muted-foreground shadow-sm">
            {label}
        </div>
    )
}

/**
 * Live (WYSIWYG) editor. Isolated as its own component so we can drive
 * re-initialisation purely via React `key`, with no manual editor.children
 * mutation. The parent supplies `key={path}` so each file gets a fresh
 * `usePlateEditor({ value })` call — Plate sees the parsed Slate tree at
 * mount and renders it, instead of staying stuck at its default empty value.
 *
 * Why not the previous shape (useRef + `editor.children = parse(...)`):
 *   Direct mutation of `editor.children` bypasses Slate's controlled-update
 *   flow, so the React subtree never re-renders. Combined with empty-default
 *   editor state, the visible result was either an empty editor or
 *   (when the fallback paragraph caught a deserialize failure) the raw
 *   markdown source painted as plain text. Going through `usePlateEditor`'s
 *   `value` config is the documented way to seed initial content in Plate
 *   0.48; remount-on-key is the documented way to switch documents.
 */
function MarkdownLiveBody({
    initialMarkdown,
    onMarkdownChange,
    readOnly = false,
    collab,
}: {
    initialMarkdown: string
    onMarkdownChange: (md: string) => void
    readOnly?: boolean
    collab?: SpaceCollabHandle
}) {
    // Compute the initial Slate Value once per mount. The deserialise needs
    // an editor; spinning a throwaway one is cheap and decouples it from
    // the live editor instance (avoids ordering issues with usePlateEditor).
    const initialValue = useMemo(() => {
        const tempEditor = createSpacePlateEditor()
        return parseMarkdownToValue(tempEditor, initialMarkdown)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []) // mount only — outer `key` causes a fresh mount on file/mode change

    const editor = usePlateEditor({
        plugins: MARKDOWN_EDITOR_PLUGINS,
        components: MARKDOWN_COMPONENTS,
        value: initialValue,
    })

    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current)
        }
    }, [])

    return (
        <div className="things-markdown theme-light fancy-code fancy-highlight heading-underline-color relative h-full overflow-auto bg-background">
            <CollabBadge collab={collab} />
            <div className="markdown-reading-view">
                <div className="markdown-preview-view markdown-rendered">
                    <Plate
                        editor={editor}
                        readOnly={readOnly}
                        onChange={({ value }) => {
                            if (timerRef.current) clearTimeout(timerRef.current)
                            timerRef.current = setTimeout(() => {
                                const md = valueToMarkdown(editor, value)
                                onMarkdownChange(md)
                            }, 800)
                        }}
                    >
                        <PlateContent placeholder="开始编写..." className={PLATE_STYLES} />
                    </Plate>
                </div>
            </div>
        </div>
    )
}

export function MarkdownEditor({ path, content, draft, setDraft, mode, readOnly, collab, isLoading }: Props) {
    if (mode === 'read') {
        return (
            <div className="relative h-full overflow-auto bg-background">
                <CollabBadge collab={collab} />
                <div className="mx-auto max-w-3xl">
                    <MarkdownView markdown={content} theme="things" headingAnchors className="prose px-3 py-2" />
                </div>
            </div>
        )
    }

    if (mode === 'live') {
        // task 202605241200-space-ux-polish (post-review):
        //
        // Previously remounted by `key={path|loaded|empty}` so the editor
        // would pick up the draft when async fetch resolved — but codex +
        // agy review caught the race: if a user starts typing while
        // content is still loading, draft transitions "" → real text,
        // key flips, the editor remounts, and the user's keystrokes are
        // discarded with the throwaway editor instance.
        //
        // Safer model: don't mount the Plate editor until the parent's
        // fetch has resolved. key={path} alone is then correct because
        // by the time we render, draft already holds the file content.
        if (isLoading) {
            return (
                <div className="relative h-full overflow-auto bg-background">
                    <CollabBadge collab={collab} />
                    <div className="flex h-full items-center justify-center px-3 py-2 text-sm text-muted-foreground">
                        加载中…
                    </div>
                </div>
            )
        }
        return (
            <MarkdownLiveBody
                key={path}
                initialMarkdown={draft}
                readOnly={readOnly}
                collab={collab}
                onMarkdownChange={(md) => {
                    if (md !== draft) setDraft(md)
                }}
            />
        )
    }

    return (
        <div className="relative grid h-full min-h-0 grid-cols-2">
            <CollabBadge collab={collab} />
            <div className="border-r border-border">
                <MonacoEditor
                    language="markdown"
                    value={draft}
                    onChange={(next) => setDraft(next ?? '')}
                    options={{
                        ...MONACO_OPTIONS,
                        readOnly,
                    }}
                />
            </div>
            <div className="overflow-auto">
                <MarkdownView markdown={draft} theme="things" className="prose px-3 py-2" />
            </div>
        </div>
    )
}
