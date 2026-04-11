'use client'

import { useState } from 'react'
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface FormatRule {
  category: string
  rule: string
  example: string
  confidence: number
}

export interface FormatData {
  type: 'format'
  rules: FormatRule[]
}

interface FormatRulesViewProps {
  data: FormatData
  editable?: boolean
  onChange?: (data: FormatData) => void
  className?: string
}

const CATEGORY_ICONS: Record<string, string> = {
  heading: '📝',
  list: '📋',
  code: '</>',
  table: '📊',
  image: '🖼',
  quote: '"',
  emphasis: '✦',
  spacing: '↕',
}

export function FormatRulesView({ data, editable = false, onChange, className }: FormatRulesViewProps) {
  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-sm font-semibold">Format Rules</span>
        <span className="text-[11px] text-muted-foreground">
          ({data.rules.length} rules)
        </span>
      </div>

      {data.rules.map((rule, i) => (
        <RuleCard key={i} rule={rule} editable={editable} />
      ))}

      {editable && (
        <button
          type="button"
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground px-2 py-1.5"
        >
          <Plus className="h-3 w-3" /> Add rule
        </button>
      )}
    </div>
  )
}

function RuleCard({ rule, editable }: { rule: FormatRule; editable: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const icon = CATEGORY_ICONS[rule.category] || '📌'
  const confidenceColor =
    rule.confidence >= 0.9 ? 'text-green-600' : rule.confidence >= 0.7 ? 'text-yellow-600' : 'text-red-500'

  return (
    <div className="rounded-lg border bg-card overflow-hidden">
      <div className="flex items-start gap-2 px-3 py-2.5">
        {editable && <GripVertical className="h-4 w-4 text-muted-foreground/40 mt-0.5 cursor-grab" />}

        <span className="text-base shrink-0">{icon}</span>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-medium uppercase text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
              {rule.category}
            </span>
            <span className={cn('text-[10px] font-medium', confidenceColor)}>
              {Math.round(rule.confidence * 100)}%
            </span>
          </div>
          <p className="text-[13px] mt-1">{rule.rule}</p>
        </div>

        <div className="flex gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground hover:text-foreground"
          >
            {expanded ? 'Hide' : 'Example'}
          </button>
          {editable && (
            <>
              <button type="button" className="p-1 rounded hover:bg-accent" title="Edit">
                <Pencil className="h-3 w-3 text-muted-foreground" />
              </button>
              <button type="button" className="p-1 rounded hover:bg-destructive/10" title="Delete">
                <Trash2 className="h-3 w-3 text-muted-foreground" />
              </button>
            </>
          )}
        </div>
      </div>

      {expanded && rule.example && (
        <div className="px-3 pb-3">
          <pre className="text-[12px] leading-5 bg-[#1e1e2e] text-[#cdd6f4] rounded-md p-3 overflow-x-auto">
            {rule.example}
          </pre>
        </div>
      )}
    </div>
  )
}
