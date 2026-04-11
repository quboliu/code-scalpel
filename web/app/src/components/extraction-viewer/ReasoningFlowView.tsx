'use client'

import { useState } from 'react'
import { ArrowRight, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface FlowStep {
  role: string
  label: string
  description: string
  techniques?: string[]
  sub_steps?: { label: string; description: string }[]
}

export interface ReasoningData {
  type: 'reasoning'
  pattern: string
  pattern_label: string
  flow: FlowStep[]
}

interface ReasoningFlowViewProps {
  data: ReasoningData
  editable?: boolean
  onChange?: (data: ReasoningData) => void
  className?: string
}

const ROLE_COLORS: Record<string, string> = {
  introduction: 'bg-blue-100 border-blue-300 dark:bg-blue-950/40 dark:border-blue-800',
  analysis: 'bg-amber-100 border-amber-300 dark:bg-amber-950/40 dark:border-amber-800',
  synthesis: 'bg-green-100 border-green-300 dark:bg-green-950/40 dark:border-green-800',
  conclusion: 'bg-purple-100 border-purple-300 dark:bg-purple-950/40 dark:border-purple-800',
}

export function ReasoningFlowView({ data, editable = false, onChange, className }: ReasoningFlowViewProps) {
  return (
    <div className={cn('space-y-4', className)}>
      <div className="mb-3">
        <span className="text-sm font-semibold">Reasoning Pattern</span>
        <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
          {data.pattern_label}
        </span>
      </div>

      {/* Flow diagram (horizontal) */}
      <div className="flex items-center gap-1 overflow-x-auto pb-2">
        {data.flow.map((step, i) => (
          <div key={i} className="flex items-center gap-1 shrink-0">
            <div className={cn(
              'px-3 py-1.5 rounded-lg border text-[11px] font-medium text-center min-w-[80px]',
              ROLE_COLORS[step.role] || 'bg-muted border-border'
            )}>
              {step.label}
            </div>
            {i < data.flow.length - 1 && (
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            )}
          </div>
        ))}
      </div>

      {/* Detail cards */}
      <div className="space-y-2">
        {data.flow.map((step, i) => (
          <StepCard key={i} step={step} index={i + 1} editable={editable} />
        ))}
      </div>

      {editable && (
        <button
          type="button"
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground px-2 py-1.5"
        >
          <Plus className="h-3 w-3" /> Add step
        </button>
      )}
    </div>
  )
}

function StepCard({ step, index, editable }: { step: FlowStep; index: number; editable: boolean }) {
  return (
    <div className={cn('rounded-lg border overflow-hidden', ROLE_COLORS[step.role] || 'bg-card border-border')}>
      <div className="flex items-start gap-2 px-3 py-2.5">
        {editable && <GripVertical className="h-4 w-4 text-muted-foreground/40 mt-0.5 cursor-grab" />}

        <span className="text-[11px] font-bold text-muted-foreground mt-0.5 shrink-0">
          {index}.
        </span>

        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-medium">{step.label}</p>
          <p className="text-[12px] text-muted-foreground mt-0.5">{step.description}</p>

          {step.techniques && step.techniques.length > 0 && (
            <div className="flex gap-1 mt-1.5 flex-wrap">
              {step.techniques.map((tech, i) => (
                <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-background/50 text-muted-foreground border">
                  {tech}
                </span>
              ))}
            </div>
          )}

          {step.sub_steps && step.sub_steps.length > 0 && (
            <div className="mt-2 ml-2 space-y-1">
              {step.sub_steps.map((sub, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px]">
                  <span className="text-muted-foreground font-medium">{index}.{i + 1}</span>
                  <span>{sub.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {editable && (
          <div className="flex gap-0.5 shrink-0">
            <button type="button" className="p-1 rounded hover:bg-accent" title="Edit">
              <Pencil className="h-3 w-3 text-muted-foreground" />
            </button>
            <button type="button" className="p-1 rounded hover:bg-destructive/10" title="Delete">
              <Trash2 className="h-3 w-3 text-muted-foreground" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
