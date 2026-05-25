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
    // task 202605242145-space-autosave-data-loss-fix: server-side revision id
    // is used as part of the MarkdownLiveBody remount key. Plate v48's
    // `usePlateEditor({value})` only honors value at mount; if the same
    // file's content swaps from empty → real (or vice versa) under the
    // same path key, Plate keeps showing the original mount snapshot.
    // Keying on `path::revisionId` makes Plate remount exactly when the
    // server-known revision changes — including the initial hydration
    // (empty → first revision) which is what fixed the "default Live
    // is blank" symptom.
    revisionId?: string
}

// 保留最小必要样式：容器布局与编辑光标处理；其余由 Things 主题接管。
// task 202605242255-space-markdown-padding-smaller: 把左右内边距从
// px-3 降到 px-2 让内容更贴边；上下 py-2 → py-1 同步收紧。things-fullwidth
// 类在 obsidian-things-scoped.css 里解除 things 主题默认的 max-width:40rem
// 居中限制（那才是用户感觉"页边距大"的真正来源，Tailwind padding 只是表面）。
const PLATE_STYLES = 'plate-editor min-h-[480px] w-full px-2 py-1 outline-none'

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
    }, []) // mount only — outer `key` causes a fresh mount on file/revision change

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
        <div className="things-markdown things-fullwidth theme-light fancy-code fancy-highlight heading-underline-color relative h-full overflow-auto bg-background">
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

export function MarkdownEditor({ path, content, draft, setDraft, mode, readOnly, collab, isLoading, revisionId }: Props) {
    if (mode === 'read') {
        // task 202605242255-space-markdown-padding-smaller: Read mode
        // intentionally keeps the centered narrow column (max-w-3xl)
        // for comfortable long-form reading; only tighten the inner
        // padding so it doesn't read as a giant blank frame.
        return (
            <div className="relative h-full overflow-auto bg-background">
                <CollabBadge collab={collab} />
                <div className="mx-auto max-w-3xl">
                    <MarkdownView markdown={content} theme="things" headingAnchors className="prose px-2 py-1" />
                </div>
            </div>
        )
    }

    if (mode === 'live') {
        // task 202605241200-space-ux-polish (round 3 — actually fixes it):
        //
        // The previous patch (isLoading-only guard) still showed empty
        // because `draft` lives in use-space-file as
        //     const [draft, setDraft] = useState('')
        //     useEffect(() => setDraft(contentData.content), [content])
        // so the timing is:
        //   isLoading: true                   → "加载中…"
        //   isLoading: false, draft: ''       → MarkdownLiveBody mounts
        //                                       with initialMarkdown=''
        //   (next tick) draft: <real text>    → too late, useMemo([])
        //                                       already seeded editor empty
        //
        // Fix: at mount time, seed the editor from `content` instead of
        // `draft`. `content` comes directly from contentData and is
        // available synchronously the same render that flips isLoading
        // to false. `draft` falls back when the user has unsaved edits
        // they want to keep across a split→live toggle (split's Monaco
        // binds draft; live's Plate seeds from it on remount).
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
        // draft || content: prefer user-edited draft if it diverged, else
        // the server content. Empty draft on a brand-new file is fine —
        // both are '' so the editor stays empty by design.
        const initialMarkdown = draft || content
        // task 202605242145: key = path::revisionId so Plate remounts when
        // server-known revision changes (including the initial '' → real
        // content hydration). Without the revisionId part, Plate stays
        // mounted with the initial empty Slate value forever (Plate v48's
        // usePlateEditor({value}) is mount-only).
        const liveKey = `${path}::${revisionId ?? 'empty'}`
        return (
            <MarkdownLiveBody
                key={liveKey}
                initialMarkdown={initialMarkdown}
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
                {/* task 202605242255: split 右栏空间窄，things-fullwidth 解除
                    40rem 居中限制让预览真正铺满，padding 同步收紧。 */}
                <MarkdownView markdown={draft} theme="things" className="things-fullwidth prose px-2 py-1" />
            </div>
        </div>
    )
}
