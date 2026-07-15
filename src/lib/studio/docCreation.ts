/* doc-creation client (v1→v2 fusion). Drives the proven plan → generate → proposal →
   apply/reject lifecycle for Markdown docs, replacing the thin studio/edit path. A Canvas
   annotation's resolved text becomes the plan's `selection_anchor` (text_context_v1) so the
   AI edits exactly that range; the proposal's preview_markdown is shown as an inline diff. */

import {
  fetchCsResponse,
  type ParadigmReference,
  type ResolvedParadigmReference,
} from '@/lib/api'

export type SelectionAnchor = { type: 'text_context_v1'; selected_text: string; prefix: string; suffix: string }

export type DocProposal = {
  id: string
  status: string
  operation_type: string
  preview_markdown: string
  summary?: string
}

export type GenerateDocPlanResult = {
  proposal: DocProposal
  resolved_references: ResolvedParadigmReference[]
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetchCsResponse(url, {
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${detail.slice(0, 200)}`)
  }
  return res.json() as Promise<T>
}

export async function createDocPlan(input: {
  targetDocumentId: string
  goal: string
  operationIntent?: string
  selectionAnchor?: SelectionAnchor
  paradigmReferences?: ParadigmReference[]
}): Promise<{ id: string }> {
  const body = {
    goal: input.goal,
    target_document_id: input.targetDocumentId,
    output_language: 'en',
    apply_mode: 'confirm',
    operation_intent: input.operationIntent,
    plan_json: input.selectionAnchor ? { selection_anchor: input.selectionAnchor } : undefined,
    paradigm_references: input.paradigmReferences,
  }
  return api<{ id: string }>(`/api/cs/doc-creation/plans`, { method: 'POST', body: JSON.stringify(body) })
}

export async function generateDocPlan(planId: string): Promise<GenerateDocPlanResult> {
  return api<GenerateDocPlanResult>(`/api/cs/doc-creation/plans/${planId}/generate`, {
    method: 'POST',
    body: '{}',
  })
}

export async function applyDocProposal(proposalId: string): Promise<{ markdown: string }> {
  const d = await api<{ revision?: { markdown_snapshot?: string }; document?: { markdown?: string } }>(
    `/api/cs/doc-creation/proposals/${proposalId}/apply`,
    { method: 'POST', body: '{}' },
  )
  return { markdown: d.revision?.markdown_snapshot ?? d.document?.markdown ?? '' }
}

export async function rejectDocProposal(proposalId: string): Promise<void> {
  await api(`/api/cs/doc-creation/proposals/${proposalId}/reject`, { method: 'POST', body: '{}' })
}

/** Build a text_context_v1 anchor by locating `selected` inside the full source. */
export function buildSelectionAnchor(source: string, selected: string): SelectionAnchor | undefined {
  const sel = selected.trim()
  if (!sel) return undefined
  const idx = source.indexOf(sel)
  const prefix = idx >= 0 ? source.slice(Math.max(0, idx - 48), idx) : ''
  const suffix = idx >= 0 ? source.slice(idx + sel.length, idx + sel.length + 48) : ''
  return { type: 'text_context_v1', selected_text: sel, prefix, suffix }
}
