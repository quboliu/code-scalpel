# 交付：code-agent 自由提问（Ask 表面）跨轮记忆

task: 202606030517-cody-conversation-memory（Step Ask）
分支：`feat/ask-conversation-memory`（隔离 worktree，base 含统一 harness 全部 + Step0 记忆）

## 变更说明

把 Ask 表面从单轮升级为跨轮记忆，全链路加法、零回归。仿 Draw 的**前端客户端 mint**模式。

### 改动文件

- `pkg/agent/engine.go`：`RunAskWithContext` 增加 `conversationID uuid.UUID` 参数；
  仅 `!= uuid.Nil` 才设 `options["conversation_id"]`。`RunAsk` 以 `uuid.Nil` 委托。
- `pkg/api/agent/handler.go`：`askRequest` 增 `conversation_id` 字段；`Handler.Ask`
  `TrimSpace`+`uuid.Parse`，仅真 UUID 才传，否则 `uuid.Nil`。
- `web/app/src/lib/api.ts`：`api.agent.ask` 增可选 `conversationId` → 请求体 `conversation_id`。
- `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx`：本地 `makeConversationId()`
  + `askConversationId` state（懒 mint、多轮复用）+「＋ 新会话」按钮。
- `pkg/agent/ask_conversation_memory_test.go`（新增）：真 UUID 写 / uuid.Nil 不写。

## 验证结果

- `go build ./...` → EXIT=0
- `go vet ./pkg/agent/... ./pkg/api/agent/...` → EXIT=0
- `go test ./pkg/agent/... ./pkg/api/agent/...` → 全 ok（含新增两例 PASS）
- `npm ci`（非 symlink）→ EXIT=0
- `npx tsc --noEmit` → EXIT=0

未做 live/docker 验证（约束：绝不 docker/live）。症状级 live 验证留待主任务整体冒烟。

## 闭环结论

- 已闭环（代码侧）。Ask 携带真 UUID conversation_id → 统一循环
  `beginConversationMemory` 开启跨轮记忆；不传 → 仍单轮（老前端、orchestrator 的
  `RunAsk` 不受影响）。
- 仅动 Ask 链，未碰 Cody / Draw / QA 的 conversation 接线，未碰 loop 核心 / contextmanager。
- 复用既有记忆机制，无新造。
