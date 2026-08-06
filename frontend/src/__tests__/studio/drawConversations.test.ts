/* 会话回放投影规则单测（方案 C）：text 拼接、tool_use 折叠为已更新画布标记、
   tool_result 载体行与 [Render feedback] 内部轮次跳过、状态注入尾巴剥离。 */

import { afterEach, describe, it, expect, vi } from 'vitest'
import {
  getDrawConversation,
  projectConversationMessages,
  type DrawConversationMessageRow,
} from '@/lib/studio/drawConversations'

function row(role: DrawConversationMessageRow['role'], content: unknown): DrawConversationMessageRow {
  return { id: crypto.randomUUID(), role, content, created_at: new Date(0).toISOString() }
}

describe('projectConversationMessages', () => {
  it('user 文本 + assistant 工具调用 → 用户原话 + 已更新画布标记', () => {
    const rows = [
      row('user', [{ type: 'text', text: '画一张登录时序图\n\n[Canvas render status] engine=mermaid last_check=ok' }]),
      row('assistant', [
        { type: 'text', text: '已生成登录时序图。' },
        { type: 'tool_use', name: 'generate_diagram_source' },
      ]),
    ]
    const out = projectConversationMessages(rows)
    expect(out).toHaveLength(2)
    expect(out[0]).toEqual({ role: 'user', text: '画一张登录时序图' })
    expect(out[1].role).toBe('assistant')
    expect(out[1].text).toBe('已生成登录时序图。')
    expect(out[1].appliedDiagram).toBe(true)
  })

  it('tool_result 载体行（user 无 text 块）与 system/tool 行不进聊天流', () => {
    const rows = [
      row('user', [{ type: 'text', text: '改成红色' }]),
      row('assistant', [{ type: 'tool_use', name: 'modify_diagram_source' }]),
      row('user', [{ type: 'tool_result' }]),
      row('assistant', [{ type: 'text', text: '已改为红色。' }]),
      row('system', [{ type: 'text', text: '内部系统行' }]),
      row('tool', [{ type: 'tool_result' }]),
    ]
    const out = projectConversationMessages(rows)
    expect(out.map((m) => m.role)).toEqual(['user', 'assistant', 'assistant'])
    // 纯工具 assistant 行折叠为占位文案 + 标记
    expect(out[1].text).toBe('Canvas updated.')
    expect(out[1].appliedDiagram).toBe(true)
  })

  it('自愈重试的 [Render feedback] 内部轮次跳过', () => {
    const rows = [
      row('user', [{ type: 'text', text: '[Render feedback] The mermaid source you produced failed render validation with:\nParse error' }]),
      row('assistant', [{ type: 'text', text: '已修复语法。' }, { type: 'tool_use', name: 'generate_diagram_source' }]),
    ]
    const out = projectConversationMessages(rows)
    expect(out).toHaveLength(1)
    expect(out[0].role).toBe('assistant')
  })

  it('content 非数组（脏行）不崩溃、静默跳过', () => {
    const rows = [row('user', 'not-an-array'), row('assistant', [{ type: 'text', text: 'ok' }])]
    const out = projectConversationMessages(rows)
    expect(out).toHaveLength(1)
    expect(out[0].text).toBe('ok')
  })
})

describe('getDrawConversation', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('retains the latest user turn resolved references', async () => {
    const detail = {
      conversation: {
        id: 'conversation-1',
        title: '架构图',
        created_at: '2026-07-15T00:00:00Z',
      },
      messages: [],
      resolved_references: [
        {
          paradigm_id: '50010203-0405-4607-8809-0a0b0c0d0e0f',
          title: '证据驱动架构',
          origin: 'fusion',
          latest_version_no: 2,
        },
      ],
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify(detail), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )

    await expect(getDrawConversation('conversation-1')).resolves.toEqual(detail)
  })
})
