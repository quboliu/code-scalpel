'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Brain, FileText, Palette, TreePine } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { StructureView, type StructureData } from './StructureView'
import { FormatRulesView, type FormatData } from './FormatRulesView'
import { ReasoningFlowView, type ReasoningData } from './ReasoningFlowView'

interface ExtractionPanelProps {
  templateId: string
  className?: string
}

type ExtractionTab = 'structure' | 'format' | 'reasoning'

const TABS: { key: ExtractionTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'structure', label: 'Structure', icon: TreePine },
  { key: 'format', label: 'Format', icon: Palette },
  { key: 'reasoning', label: 'Reasoning', icon: Brain },
]

export function ExtractionPanel({ templateId, className }: ExtractionPanelProps) {
  const [activeTab, setActiveTab] = useState<ExtractionTab>('structure')

  const extractionsQuery = useQuery({
    queryKey: ['extractions', templateId, activeTab],
    queryFn: () => api.extractions.list(templateId, activeTab),
  })

  const extractions = extractionsQuery.data?.extractions || []
  const latest = extractions[0]

  return (
    <div className={cn('flex flex-col', className)}>
      {/* Tab bar */}
      <div className="flex border-b border-border/40">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={cn(
              'flex items-center gap-1 px-3 py-2 text-[11px] font-medium transition-colors border-b-2',
              activeTab === key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon className="h-3 w-3" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-3">
        {extractionsQuery.isLoading ? (
          <div className="py-8 text-center text-[11px] text-muted-foreground">Loading...</div>
        ) : !latest || latest.status !== 'completed' ? (
          <div className="py-8 text-center">
            <FileText className="h-8 w-8 mx-auto text-muted-foreground/30 mb-2" />
            <p className="text-[12px] text-muted-foreground/60 mb-3">
              {latest?.status === 'processing'
                ? 'Extraction in progress...'
                : latest?.status === 'failed'
                ? 'Extraction failed. Try again.'
                : `No ${activeTab} extraction yet.`}
            </p>
            <button
              type="button"
              className="text-[11px] px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => {
                // Trigger extraction — requires version ID
                // This will be wired up with the actual extraction trigger
              }}
            >
              Extract {activeTab}
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'structure' && latest.extracted_content && (
              <StructureView
                data={latest.extracted_content as unknown as StructureData}
                editable
              />
            )}
            {activeTab === 'format' && latest.extracted_content && (
              <FormatRulesView
                data={latest.extracted_content as unknown as FormatData}
                editable
              />
            )}
            {activeTab === 'reasoning' && latest.extracted_content && (
              <ReasoningFlowView
                data={latest.extracted_content as unknown as ReasoningData}
                editable
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}
