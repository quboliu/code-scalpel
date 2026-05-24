# 需求分析

## 文档信息

- Task ID: 202605210242-fix-advisor-stale-conversation
- 日期: 2026-05-21
- 任务分级: A 级（Bug 修复，跨前后端 2 个文件）

## 需求背景

用户报告：使用「AI 助手」（advisor 顾问功能）问问题时，反馈
`conversation not found`，功能完全不可用。

## 症状（用户可见）

- 在 AI 助手中发送消息，界面报错 `conversation not found`。
- 反复发送均失败，AI 助手无法使用。

## 一手证据

server 日志与数据库查询：

```text
POST /api/v1/advisor/chat                      status:500   advisor.go:41 record not found
GET  /api/v1/advisor/conversations/7a83f9dc... status:404
SELECT ... FROM advisor_conversations WHERE id='7a83f9dc-...' AND user_id='1992...'  → rows:0
advisor_conversations 表行数：0
```

## 根因

1. 前端 `useAdvisorStore` 通过 zustand persist 把 `conversationId` 持久化到
   浏览器 localStorage（`advisor-storage`）。用户浏览器中存有一个
   `conversationId = 7a83f9dc-bb53-4055-acd3-3ee8f2ee4624`。
2. 后端 `advisor_conversations` 表为空（0 行）——该对话在数据库中不存在
   （数据库曾被重建，旧对话数据已不在）。
3. 用户发消息时，前端带上这个已失效的 `conversation_id` 调
   `POST /advisor/chat`；后端 `Chat()` 查不到对应记录，直接返回错误
   `conversation not found`，handler 返回 HTTP 500。
4. 该 `conversationId` 是持久化的，每次发消息都带它、每次都 500；前端
   `loadConversation` 的失败分支是「静默失败」，不清理这个失效 ID——用户
   因此被永久卡死。

## 目标

1. 用户即使持有一个已失效的 `conversation_id`，发消息也能成功（AI 助手恢复
   可用）。
2. 前端不再因持久化的失效 `conversation_id` 永久卡死。

## 非目标

- 不调查/不恢复 `advisor_conversations` 表为何为空（历史数据已不可恢复，且非
  本次修复范围）。
- 不改 advisor 的其他能力（流式、记忆、工具）。

## 影响范围

- 后端：`pkg/agent/advisor.go` 的 `AdvisorEngine.Chat()`。
- 前端：`web/app/src/stores/useAdvisorStore.ts` 的 `loadConversation`。

## 约束条件

- 遵循 CLAUDE.md 强制工作流与调试纪律——修复后须做**症状级验证**：真实复现
  「带一个不存在的 conversation_id 发消息」并确认不再失败。
- 落盘文档使用新加坡中文。

## 风险点

- 后端「查不到对话则降级新建」需保证不影响正常情况（带有效 conversation_id
  时仍续用该对话）。
- 不能因为降级新建而掩盖真正的越权访问——advisor 是用户私有的个人助手，
  查询本就带 `user_id` 条件，降级新建只会为当前用户创建属于自己的新对话，
  不构成越权。

## 验收标准

1. 带一个数据库中不存在的 `conversation_id` 调 `POST /advisor/chat`，返回
   成功（非 500），并返回一个新的、有效的 `conversation_id`。
2. 带有效 `conversation_id` 调 `POST /advisor/chat`，仍续用原对话（行为不变）。
3. 前端 `loadConversation` 遇到 404 时清理失效的 `conversationId`，不再静默
   保留。
4. 后端 `go build` / `go vet`、前端 `tsc` / `next build` 通过。
5. 症状级验证：复现用户场景（持有失效 ID 发消息）确认 AI 助手恢复可用。
