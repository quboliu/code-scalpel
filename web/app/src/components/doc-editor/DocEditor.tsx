'use client'

import { useCallback, useRef, useState } from 'react'
import type { Editor, JSONContent } from '@tiptap/core'

import { TiptapEditor } from './TiptapEditor'
import { EditorToolbar } from './EditorToolbar'
import { OutlinePanel } from './OutlinePanel'
import { StatusBar, type SaveStatus } from './StatusBar'
import { useAutoSave } from './hooks/useAutoSave'
import { serializeToMarkdown } from './utils/markdown-serializer'

export interface DocEditorProps {
  templateId: string
  initialContent?: JSONContent | string
  versionNo?: number
  onSave?: (json: JSONContent, markdown: string) => Promise<void>
  className?: string
}

export function DocEditor({ templateId, initialContent, versionNo, onSave, className }: DocEditorProps) {
  const [editor, setEditor] = useState<Editor | null>(null)
  const [showOutline, setShowOutline] = useState(true)

  const handleSave = useCallback(
    async (json: JSONContent, _text: string) => {
      const markdown = serializeToMarkdown(json)
      if (onSave) await onSave(json, markdown)
    },
    [onSave]
  )

  const { saveStatus } = useAutoSave({
    editor,
    templateId,
    onSave: handleSave,
  })

  const handleEditorCreate = useCallback((ed: Editor) => {
    setEditor(ed)
  }, [])

  return (
    <div className={`flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden ${className || ''}`}>
      {/* Top toolbar */}
      <EditorToolbar editor={editor} />

      {/* Main content area */}
      <div className="flex flex-1 overflow-hidden" style={{ minHeight: 400 }}>
        {/* Outline panel */}
        {showOutline && (
          <div className="w-48 shrink-0 border-r border-border/40 overflow-auto hidden lg:block">
            <OutlinePanel editor={editor} />
          </div>
        )}

        {/* Editor area */}
        <div className="relative flex-1 overflow-auto">
          <TiptapEditor
            content={initialContent}
            placeholder="Type / for commands..."
            onUpdate={({ editor: _ed }) => {
              // Auto-save handles persistence
            }}
            onCreate={handleEditorCreate}
          />
        </div>
      </div>

      {/* Status bar */}
      <StatusBar editor={editor} saveStatus={saveStatus} versionNo={versionNo} />
    </div>
  )
}
