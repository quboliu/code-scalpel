/* Agent runtime / LLM config — read-only view of /api/cs/agent/config (v1).
   api_key is already masked by the backend. Writing config is a later step. */

import { fetchCsResponse } from '@/lib/api'

export type GenerationConfig = {
  provider: string
  model: string
  base_url: string
  api_key_masked: string
  configured: boolean
  max_tokens: number
  temperature: number
  timeout: string
  context_window_size: number
}

export type EmbeddingConfig = {
  provider: string
  model: string
  base_url: string
  api_key_masked: string
  configured: boolean
  dimensions: number
  send_dimensions: boolean
}

export type VisionConfig = {
  provider: string
  model: string
  base_url: string
  api_key_masked: string
  configured: boolean
  enabled: boolean
}

export type DrawioLayoutMode = 'direct' | 'ir_graphviz'

export type DiagramConfig = {
  drawio_layout_mode: DrawioLayoutMode | string
}

export type VisionSource = 'generation' | 'vision_aux' | string

export type ProviderInfo = {
  name: string
  model: string
  available: boolean
  supports_tool_use: boolean
  supports_streaming: boolean
  priority: number
  context_window_size?: number
}

export type BindingDetail = { provider: string; model: string }

export type AgentRuntime = {
  max_steps?: number
  step_timeout?: string
  max_timeout?: string
  max_parallel?: number
  context_window_size?: number
  memory_enabled?: boolean
  enable_evaluation?: boolean
}

export type TokenStats = {
  total_input: number
  total_output: number
  by_provider: Record<string, { total_input: number; total_output: number; call_count?: number }>
}

export type AgentConfig = {
  agent?: AgentRuntime
  generation: GenerationConfig
  embedding?: EmbeddingConfig
  vision?: VisionConfig
  diagram?: DiagramConfig
  vision_available?: boolean
  vision_source?: VisionSource
  providers?: ProviderInfo[]
  bindings?: Record<string, BindingDetail>
  default_provider?: string
  config_source?: string
  config_updated_at?: string
  feature_flags?: Record<string, unknown>
  token_stats?: TokenStats
}

async function get<T>(url: string): Promise<T> {
  const res = await fetchCsResponse(url, { cache: 'no-store' })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${url} ${detail.slice(0, 200)}`)
  }
  return res.json() as Promise<T>
}

export async function getAgentConfig(): Promise<AgentConfig> {
  return get<AgentConfig>(`/api/cs/agent/config`)
}

/* —— writes (PUT). Only changed fields are sent; api_key is omitted unless the user
   types a new one (the backend keeps the existing key when api_key is absent). —— */
export type GenerationPatch = Partial<{
  provider: string
  model: string
  base_url: string
  api_key: string
  max_tokens: number
  temperature: number
  timeout: string
  context_window_size: number
}>
export type EmbeddingPatch = Partial<{
  provider: string
  model: string
  base_url: string
  api_key: string
  dimensions: number
  send_dimensions: boolean
}>
export type VisionPatch = Partial<{
  provider: string
  model: string
  base_url: string
  api_key: string
  enabled: boolean
}>
export type DiagramPatch = Partial<{
  drawio_layout_mode: DrawioLayoutMode
}>

async function put<T>(url: string, body: unknown): Promise<T> {
  const res = await fetchCsResponse(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
  if (!res.ok) {
    const d = await res.text().catch(() => '')
    throw new Error(`${res.status} ${d.slice(0, 200)}`)
  }
  return res.json().catch(() => ({}) as T)
}
export const updateGeneration = (patch: GenerationPatch) => put<unknown>(`/api/cs/agent/config/generation`, patch)
export const updateEmbedding = (patch: EmbeddingPatch) => put<unknown>(`/api/cs/agent/config/embedding`, patch)
export const updateVision = (patch: VisionPatch) => put<unknown>(`/api/cs/agent/config/vision`, patch)
export const updateDiagram = (patch: DiagramPatch) => put<unknown>(`/api/cs/agent/config/diagram`, patch)

export type ToolRoutes = { routable_tools: string[]; routes: Record<string, string> }
export const getToolRoutes = () => get<ToolRoutes>(`/api/cs/agent/tool-routes`)
export const updateBindings = (patch: Record<string, string>) => put<unknown>(`/api/cs/agent/provider-bindings`, patch)
export const updateToolRoutes = (patch: Record<string, string>) => put<unknown>(`/api/cs/agent/tool-routes`, patch)
export const updateFlag = (key: string, value: unknown) => put<unknown>(`/api/cs/agent/flags`, { key, value })

// Component labels for the agent routing (bindings) section.
export const COMPONENT_LABEL: Record<string, string> = {
  loop: 'Loop',
  planner: 'Planner',
  synthesizer: 'Synthesizer',
  evaluator: 'Evaluator',
  relay: 'Relay',
}
