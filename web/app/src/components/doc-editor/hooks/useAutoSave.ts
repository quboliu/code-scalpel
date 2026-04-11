import { useCallback, useEffect, useRef, useState } from 'react'
import type { Editor, JSONContent } from '@tiptap/core'
import type { SaveStatus } from '../StatusBar'

interface UseAutoSaveOptions {
  editor: Editor | null
  templateId: string
  /** Delay in ms before triggering a remote save after last edit. Default: 5000 */
  saveDelay?: number
  /** Callback to persist the content remotely */
  onSave: (json: JSONContent, markdown: string) => Promise<void>
}

/**
 * Auto-save hook: saves to localStorage immediately on change (draft),
 * and calls onSave after `saveDelay` ms of inactivity.
 */
export function useAutoSave({ editor, templateId, saveDelay = 5000, onSave }: UseAutoSaveOptions) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave

  const draftKey = `doc-editor-draft-${templateId}`

  // Save draft to localStorage immediately
  const saveDraft = useCallback(
    (json: JSONContent) => {
      try {
        localStorage.setItem(draftKey, JSON.stringify(json))
      } catch {
        // localStorage may be full; ignore
      }
    },
    [draftKey]
  )

  // Load draft from localStorage
  const loadDraft = useCallback((): JSONContent | null => {
    try {
      const raw = localStorage.getItem(draftKey)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }, [draftKey])

  // Clear draft
  const clearDraft = useCallback(() => {
    localStorage.removeItem(draftKey)
  }, [draftKey])

  // Schedule remote save
  const scheduleRemoteSave = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    setSaveStatus('editing')

    timerRef.current = setTimeout(async () => {
      if (!editor || editor.isDestroyed) return

      setSaveStatus('saving')
      try {
        const json = editor.getJSON()
        const text = editor.getText()
        await onSaveRef.current(json, text)
        setSaveStatus('saved')
        clearDraft()

        // Reset to idle after 3s
        setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 3000)
      } catch {
        setSaveStatus('error')
      }
    }, saveDelay)
  }, [editor, saveDelay, clearDraft])

  // Listen to editor updates
  useEffect(() => {
    if (!editor) return

    const handleUpdate = () => {
      const json = editor.getJSON()
      saveDraft(json)
      scheduleRemoteSave()
    }

    editor.on('update', handleUpdate)
    return () => {
      editor.off('update', handleUpdate)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [editor, saveDraft, scheduleRemoteSave])

  return { saveStatus, loadDraft, clearDraft, setSaveStatus }
}
