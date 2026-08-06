# 04 Step 0 集成 + live 症状级验证（主控）

task: 202606030517-cody-conversation-memory

## 集成（main）
- 0a 存储（`560c8c55`，含去 `gorm.io/datatypes` 改 string+jsonb `e644aa15`）+ 0b/0c contextmanager+循环 store-backed（`a0566e9e`）+ 会话身份键修正（`788ee5bc`）全部 merged。
- `/` 命令分组+排序（ADR 0015 遗留）独立并行落地（同 `e644aa15`）。
- 集成 `go build ./...` 通过；`go test ./pkg/agent/...`（含 contextmanager 不切散 tool 配对测 + 新 id-keyed 隔离测）全绿。

## 部署
- `docker compose build server frontend` exit 0 → `up -d --no-deps server frontend`；server Up(healthy)，无 AutoMigrate lock。
- AutoMigrate 建出新表：`conversations`、`conversation_messages` ✅。

## live 症状级验证

### headline：Cody 跨轮记忆（真实 LLM 两轮）
- turn 1：`请记住:我最喜欢的数字是 73`（新会话）→ assistant 落库。
- turn 2：同 `conversation_id` `我最喜欢的数字是几?` → **assistant 回答含 "73"** ✅。
- 判据：turn-2 答案含 73 ⇔ LLM 看到了 turn-1 的回放历史 ⇒ **失忆修好**。

### 存储累积 + 键修正（无 scope 坍缩）
- 验证后查库：`conversations=1`、`conversation_messages=5`、`surface=cody`。
- 两轮累积在**同一条** conversation（按 `conversation_id` 1:1 键），**没坍缩成全局一条、也没每轮 fork** ✅。

### `/` 命令分组（前端）
- Cody `/` 浮层出组头：`BUILT-IN`→/clear、`ANALYSIS`→/architecture_review…，按类别分组、页相关靠前 ✅。
- **console errors 0**（全程）。

## 结论
**Step 0 闭环：headline 失忆 bug 在 live 修复并实证。** 共享全轨迹会话存储 + contextmanager 预算窗口 + store-backed 循环 + 会话身份 1:1 键全部就位，Cody 多轮记忆成立、会话隔离正确、无回归。
- 已知边界（设计内）：Ask 暂单轮（无前端线程 id，待 follow-up 补 thread plumbing）；compaction(Phase 2)/cache(Phase 3) 待续；Draw/QA tool 化 = Step 1/2。
