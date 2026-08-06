# 02 现状分析

## 文档信息

- Task ID: 202606041025-cody-composer-actions
- 需求标题: Cody 三形态 Composer 能力与会话复制补齐
- 日期: 2026-06-04
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/components/cody/Cody.tsx`
- 前端状态: `web/app/src/stores/useAdvisorStore.ts`
- 共享 Composer: `web/app/src/components/composer/Composer.tsx`
- Cody registry: `web/app/src/components/cody/codyRegistry.tsx`
- 消息展示: `web/app/src/components/advisor/chat-message.tsx`
- 后端会话展示: `pkg/agent/conversation_store.go`
- 后端引用水合: `pkg/agent/references.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/components/cody/Cody.tsx` | Cody 四形态状态机与 UI | 是 |
| `web/app/src/components/composer/Composer.tsx` | 共享 `@` / `/` 输入组件 | 是 |
| `web/app/src/components/advisor/chat-message.tsx` | panel 形态消息展示 | 是 |
| `web/app/src/stores/useAdvisorStore.ts` | Cody 发送、历史、会话状态 | 是 |
| `web/app/src/lib/i18n.tsx` | Cody 新按钮文案 | 是 |
| `pkg/agent/references.go` | `@` 引用水合与 query 拼接 | 是 |
| `pkg/agent/conversation_store.go` | 历史消息投影成 AdvisorMessage | 是 |
| `pkg/agent/references_test.go` / `conversation_store_test.go` | 后端回归测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
Cody Composer / bar input
  -> useAdvisorStore.sendMessage
  -> api.advisor.chat / publicChat
  -> AdvisorEngine.Chat
  -> Engine.RunAdvisorChatWithContext
  -> composeAskQuery 水合 @ 引用并拼进 query
  -> AgentLoop.persistMessage 持久化 user query
  -> ConversationStore.LoadDisplayMessages 投影给历史接口
```

### 2.2 关键调用说明

- `panel` 和 `fullscreen` 已使用共享 `Composer`，可发送 `references` 和 `command`。
- `bar` 形态仍使用纯 `<input>` 和 `barDraft`，不能触发共享 Composer。
- `composeAskQuery` 把 `【本轮引用的资源（@）】` 与水合正文拼进 `query`。
- Agent loop 用同一个 `query` 作为 LLM 输入和持久化 user message。
- `LoadDisplayMessages` 对 user message 只做 `ExtractText`，没有剥离内部注入块。

## 3. 当前实现机制

### 3.1 功能行为

- Cody 形态: 代码使用 `inline` / `bar` / `panel` / `fullscreen`；领域上 `bar` 属于收起快捷形态，`panel` 属于 floating 展开形态。
- 新会话: 全屏侧栏有文字 New chat，panel 历史侧栏只在全屏条件下基本不会显示；bar/inline 没有入口。
- 复制: fullscreen assistant 回复有单条 Copy；panel 使用 `ChatMessage` 无 Copy；无复制全会话。
- `@` 展示: 历史里 user message 可显示完整水合资源正文。

### 3.2 关键逻辑

- `Composer` 已有 `@` / `/` 触发、候选浮层、引用托盘和命令 chip。
- `codyRegistry` 已按 ADR 0015 提供稳定全集 registry。
- `sendMessage` 已能把 `ComposerReference[]` 和 `ComposerCommand` 转成后端负载。
- `resolveReferenceContext` 负责 owner 校验和小资源 inline / codeset 句柄。

### 3.3 已有保护/约束

- `@` 候选和 resolver 均维持 owner-scoped / system 可见约束。
- `Composer` 使用真实 textarea，保留 CJK IME 鲁棒性。
- 复制单条消息已有 clipboard fallback。

## 4. 已知问题

- bar 未接共享 Composer。
- 三形态动作入口不一致。
- panel 单条复制缺失。
- 复制全会话能力缺失。
- 历史显示层暴露 `@` 水合 prompt 上下文。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cody UI 状态机。
- 共享 Composer。
- 统一 conversation store。

### 5.2 相关接口

- advisor chat / public chat 请求已经支持 `references` 和 `command`。
- history 响应沿用 `AdvisorMessage`，可通过 `metadata` 字符串附加展示引用摘要。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `conversation_messages.content` 存完整结构化 blocks，仍作为 LLM 历史真源。
- `AdvisorMessage.metadata` 是历史 DTO 字段，可承载展示摘要，不需要 schema 变更。

## 6. 上下游影响

### 6.1 上游依赖

- Cody page context 默认引用仍由 `derivePrimaryReference` 提供。
- Composer 候选接口仍由现有 `api.composer` 和 `api.space` 提供。

### 6.2 下游影响

- 复制全会话只读当前前端 message state，不影响后端。
- 历史展示投影改变只影响 advisor history API 的 user bubble 可见内容，不影响 LLM 历史。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: bar 未复用 Composer；动作入口未统一；历史展示未区分 LLM 输入和人读显示。
- 后续设计重点: 在不改 schema 和不削弱 resolver 的前提下补齐 UI，并在展示投影层清理 `@` 水合块。
