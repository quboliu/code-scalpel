'use client'

import type { Editor } from '@tiptap/core'
import { cn } from '@/lib/utils'

export type SaveStatus = 'idle' | 'editing' | 'saving' | 'saved' | 'error'

interface StatusBarProps {
  editor: Editor | null
  saveStatus: SaveStatus
  versionNo?: number
  className?: string
}

const STATUS_LABELS: Record<SaveStatus, { text: string; color: string }> = {
  idle: { text: '', color: '' },
  editing: { text: 'Editing...', color: 'text-yellow-500' },
  saving: { text: 'Saving...', color: 'text-blue-500' },
  saved: { text: 'Saved', color: 'text-green-500' },
  error: { text: 'Save failed', color: 'text-red-500' },
}

export function StatusBar({ editor, saveStatus, versionNo, className }: StatusBarProps) {
  if (!editor) return null

  const chars = editor.storage.characterCount?.characters() ?? 0
  const words = editor.storage.characterCount?.words() ?? 0
  const status = STATUS_LABELS[saveStatus]

  return (
    <div
      className={cn(
        'flex items-center gap-4 border-t border-border/40 bg-muted/20 px-4 py-1.5 text-[11px] text-muted-foreground',
        className
      )}
    >
      <span>{chars.toLocaleString()} chars</span>
      <span>{words.toLocaleString()} words</span>
      {versionNo != null && <span>v{versionNo}</span>}
      {status.text && (
        <span className={cn('ml-auto font-medium', status.color)}>
          {saveStatus === 'saved' ? '✓ ' : ''}
          {status.text}
        </span>
      )}
    </div>
  )
}
