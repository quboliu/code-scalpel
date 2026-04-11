'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import type { Editor, JSONContent } from '@tiptap/core'

import { getExtensions } from './utils/tiptap-config'
import { BubbleToolbar } from './BubbleToolbar'
import { SlashCommand } from './SlashCommand'
import { DocLinkSearch } from '../doc-links/DocLinkSearch'

export interface TiptapEditorProps {
  content?: JSONContent | string
  placeholder?: string
  editable?: boolean
  onUpdate?: (props: { editor: Editor; json: JSONContent; text: string }) => void
  onCreate?: (editor: Editor) => void
  className?: string
}

export function TiptapEditor({
  content,
  placeholder,
  editable = true,
  onUpdate,
  onCreate,
  className,
}: TiptapEditorProps) {
  const onUpdateRef = useRef(onUpdate)
  onUpdateRef.current = onUpdate

  const editor = useEditor({
    extensions: getExtensions(placeholder),
    content: content || '',
    editable,
    editorProps: {
      attributes: {
        class: [
          'tiptap-editor prose prose-sm dark:prose-invert max-w-none',
          'focus:outline-none min-h-[300px] px-8 py-6',
        ].join(' '),
      },
    },
    onUpdate: ({ editor }) => {
      onUpdateRef.current?.({
        editor,
        json: editor.getJSON(),
        text: editor.getText(),
      })
    },
    onCreate: ({ editor }) => {
      onCreate?.(editor)
    },
  })

  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      editor.setEditable(editable)
    }
  }, [editor, editable])

  if (!editor) return null

  return (
    <div className={className}>
      <BubbleToolbar editor={editor} />
      <SlashCommand editor={editor} />
      <DocLinkSearch editor={editor} />
      <EditorContent editor={editor} />
    </div>
  )
}
