# Step 2 验证：Graph QA 接入统一循环

task: 202606030517-cody-conversation-memory
环境：隔离 worktree，**绝不 docker/live**（cutover 前 live 验证由主控做）

## 后端

- `go build ./...` → 通过（EXIT 0）
- `go vet ./pkg/api/graph/... ./pkg/agent/... ./internal/config/...` → 通过（EXIT 0）
- `go test ./pkg/api/graph/... ./pkg/agent/... ./pkg/rag/...` → 全 ok
  - 新增 `pkg/api/graph/unified_qa_test.go`：6 个用例全 PASS
    - `tool_use→tool_start`、`step_complete→tool_result`、`text_delta→delta`（空丢弃）
    - `session_done` / `error` 为终止事件（终止后不再处理后续事件）
    - `QAGraphToolNames` 含 execute_cypher/search_entities/get_callers/list_packages/get_call_hotspots
  - 编译期接口守卫：`*agent.Engine` 满足 `UnifiedQARunner`、`*agent.ConversationStore` 满足 `QAConversationResolver`（接口漂移 → build 失败而非静默）
- `go test ./pkg/api/...`：仅 `pkg/api/doccreation` FAIL，**与本改动无关**——
  失败原因是 SQLite fixture 缺 `forked_from_diagram_set_id` / `source_space_item_id` 列（既存 migration 漂移），
  本改动未触碰 doccreation / 这些 model；`git diff --name-only` 确认无 doccreation 文件。

## 前端

- `npm ci`（worktree `web/app`，非 symlink）→ 通过
- `npx tsc --noEmit` → EXIT 0（零类型错误）

## 未做（按硬约束）

- live / docker 冒烟、`frontend-verify` puppeteer 截图：cutover 前由主控在 live 上做（开 flag + 真实多轮 QA + console 0）
- 真实多轮记忆生效的症状级证据：需 live + 真 LLM，留主控 cutover 时验
