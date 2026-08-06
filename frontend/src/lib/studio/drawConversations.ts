/* Draw 面会话读取客户端（方案 C：会话一等实体 + 文件锚定）。
   后端三端点（task 202607112308）：list（按 diagram_set_id 过滤）/ get（消息树
   回放）/ delete。写路径不变——POST /draw-agent/chat 的统一 loop 每轮全轨迹落库，
   本模块只负责「刷新/切文件后把历史找回来」。

   核心语义护栏：回放历史 ≠ 回放画布。画布唯一真源是文件当前持久化源码；
   历史消息里的旧 source 只折叠为「已更新画布」标记，绝不写回画布（否则打开
   旧会话会把图倒回旧版）。 */

import { fetchCsApi, type ResolvedParadigmReference } from '@/lib/api'

export type DrawConversationHead = {
  id: string
  title: string
  entity_id?: string
  last_message_at?: string
  created_at: string
}

/** 统一存储的 ContentBlock（text / tool_use / tool_result）最小投影视图。 */
type ContentBlock = {
  type: string
  text?: string
  name?: string
}

export type DrawConversationMessageRow = {
  id: string
  parent_id?: string
  role: 'user' | 'assistant' | 'system' | 'tool'
  content: ContentBlock[] | unknown
  created_at: string
}

export type DrawConversationDetail = {
  conversation: DrawConversationHead
  messages: DrawConversationMessageRow[]
  resolved_references: ResolvedParadigmReference[]
}

/** 回放投影后的一条聊天消息（与 AiPanel 的 Msg 对齐的子集）。 */
export type ReplayedMessage = {
  role: 'user' | 'assistant'
  text: string
  appliedDiagram?: boolean
}

export async function listDrawConversations(diagramSetId?: string, limit = 20): Promise<DrawConversationHead[]> {
  const q = new URLSearchParams()
  if (diagramSetId) q.set('diagram_set_id', diagramSetId)
  q.set('limit', String(limit))
  const data = await fetchCsApi<{ conversations: DrawConversationHead[] }>(`/api/cs/draw-agent/conversations?${q}`)
  return data.conversations ?? []
}

export async function getDrawConversation(
  id: string,
): Promise<DrawConversationDetail> {
  return fetchCsApi(`/api/cs/draw-agent/conversations/${id}`)
}

export async function deleteDrawConversation(id: string): Promise<void> {
  await fetchCsApi(`/api/cs/draw-agent/conversations/${id}`, { method: 'DELETE' })
}

/** 生成/修改画布的工具名（与后端 drawAllowedTools 对齐）——出现即折叠为「已更新画布」。 */
const CANVAS_TOOLS = new Set(['generate_diagram_source', 'modify_diagram_source'])

function blocksOf(row: DrawConversationMessageRow): ContentBlock[] {
  return Array.isArray(row.content) ? (row.content as ContentBlock[]) : []
}

/** 把统一存储的消息行投影成 AiPanel 聊天消息。
    规则：
    - user 行：拼接 text 块；tool_result 载体行（无 text 块）与自愈重试的
      [Render feedback] 内部轮次跳过；[Canvas render status] 内部状态尾巴剥离。
    - assistant 行：拼接 text 块；含画布工具调用则打 appliedDiagram 标记；
      纯工具行(无文字)折叠为「已更新画布」占位。
    - system / tool 行：不进聊天流。 */
export function projectConversationMessages(rows: DrawConversationMessageRow[]): ReplayedMessage[] {
  const out: ReplayedMessage[] = []
  for (const row of rows) {
    const blocks = blocksOf(row)
    const text = blocks
      .filter((b) => b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text as string)
      .join('\n')
      .trim()

    if (row.role === 'user') {
      if (!text) continue // tool_result 载体行
      if (text.startsWith('[Render feedback]')) continue // 自愈重试内部轮次
      out.push({ role: 'user', text: stripInternalBlocks(text) })
      continue
    }
    if (row.role === 'assistant') {
      const applied = blocks.some((b) => b.type === 'tool_use' && CANVAS_TOOLS.has(b.name ?? ''))
      if (!text && !applied) continue
      out.push({ role: 'assistant', text: text || 'Canvas updated.', appliedDiagram: applied || undefined })
    }
  }
  return out
}

/** 剥离发送时附加的内部上下文尾巴（渲染状态注入等），只留用户原话。 */
function stripInternalBlocks(text: string): string {
  const idx = text.indexOf('\n\n[Canvas render status]')
  return (idx >= 0 ? text.slice(0, idx) : text).trim()
}
