'use client'

import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, StickyNote } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CalloutType } from '../extensions/callout'

const CALLOUT_STYLES: Record<CalloutType, { icon: React.ComponentType<{ className?: string }>; bg: string; border: string; iconColor: string }> = {
  info: { icon: Info, bg: 'bg-blue-50 dark:bg-blue-950/30', border: 'border-blue-200 dark:border-blue-800', iconColor: 'text-blue-500' },
  warning: { icon: AlertTriangle, bg: 'bg-yellow-50 dark:bg-yellow-950/30', border: 'border-yellow-200 dark:border-yellow-800', iconColor: 'text-yellow-500' },
  error: { icon: AlertCircle, bg: 'bg-red-50 dark:bg-red-950/30', border: 'border-red-200 dark:border-red-800', iconColor: 'text-red-500' },
  success: { icon: CheckCircle2, bg: 'bg-green-50 dark:bg-green-950/30', border: 'border-green-200 dark:border-green-800', iconColor: 'text-green-500' },
  note: { icon: StickyNote, bg: 'bg-purple-50 dark:bg-purple-950/30', border: 'border-purple-200 dark:border-purple-800', iconColor: 'text-purple-500' },
}

export function CalloutBlock({ node, updateAttributes }: NodeViewProps) {
  const calloutType = (node.attrs.type || 'info') as CalloutType
  const style = CALLOUT_STYLES[calloutType] || CALLOUT_STYLES.info
  const Icon = style.icon

  return (
    <NodeViewWrapper>
      <div className={cn('flex gap-3 rounded-lg border p-4 my-2', style.bg, style.border)}>
        <div className="flex flex-col items-center gap-1.5 pt-0.5">
          <Icon className={cn('h-5 w-5 shrink-0', style.iconColor)} />
          <select
            contentEditable={false}
            className="w-16 text-[10px] bg-transparent border-0 outline-none cursor-pointer text-muted-foreground"
            value={calloutType}
            onChange={(e) => updateAttributes({ type: e.target.value })}
          >
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="error">Error</option>
            <option value="success">Success</option>
            <option value="note">Note</option>
          </select>
        </div>
        <div className="flex-1 min-w-0">
          <NodeViewContent className="callout-content" />
        </div>
      </div>
    </NodeViewWrapper>
  )
}
