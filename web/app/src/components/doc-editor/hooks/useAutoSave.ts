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
 *
 * Skips the first update event (Tiptap initialization) to avoid
 * immediately saving on page load.
 */
export function useAutoSave({ editor, templateId, saveDelay = 5000, onSave }: UseAutoSaveOptions) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave
  const initializedRef = useRef(false)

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

  // Listen to editor updates
  useEffect(() => {
    if (!editor) return

    // Reset initialization flag when editor changes
    initializedRef.current = false

    const handleUpdate = () => {
      // Skip the first update event (Tiptap initialization / setContent)
      if (!initializedRef.current) {
        initializedRef.current = true
        return
      }

      const json = editor.getJSON()
      saveDraft(json)

      // Schedule remote save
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
          setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 3000)
        } catch (err) {
          console.warn('[AutoSave] Save failed:', err)
          setSaveStatus('error')
        }
      }, saveDelay)
    }

    editor.on('update', handleUpdate)
    return () => {
      editor.off('update', handleUpdate)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [editor, saveDelay, saveDraft, clearDraft])

  return { saveStatus, loadDraft, clearDraft, setSaveStatus }
}
