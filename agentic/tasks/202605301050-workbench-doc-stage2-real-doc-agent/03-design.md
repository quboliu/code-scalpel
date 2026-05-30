# 03 方案设计

## 设计原则

- proposal pipeline 不变：agent 只产出建议，不能绕过 proposal 直接写正文。
- 有真实 agent runtime 时不静默降级：agent 失败必须返回错误。
- 没有 agent runtime 时才使用规则 fallback，且不写 `session_id`，避免假装有 trace。
- 无项目计划是一等场景，agent session 的 `project_id` 应允许为空。

## 方案

### 1. 增加 Doc Agent Runner 抽象

在 `pkg/api/doccreation` 内定义：

- `DocAgentRunner`
- `DocAgentRequest`
- `DocAgentResult`

`Service` 通过 `WithDocAgentRunner` 注入 runner，方便测试使用 fake runner，生产使用 agent engine adapter。

### 2. agent engine 增加 global skill 入口

在 `pkg/agent/engine.go` 增加 `RunSkillGlobal`：

- 创建 `project_id = NULL` 的 agent session。
- 对 freeform skill 使用空 project id 运行现有 freeform filtered loop。
- 保留 output language / source job 输入解析逻辑。

这专门服务 doc creation 的无项目或跨项目创作，不污染 codeset-scoped `RunSkill`。

### 3. 生产 adapter 等待 agent session 成功

新增 `NewEngineDocAgentRunner(engine, timeout)`：

- 查找 `doc_creation_agent` skill。
- 构造包含 goal、plan、当前 markdown、operation、source projects、template、diagram sets 的 input JSON。
- 调用 `RunSkillGlobal`。
- 轮询 `engine.GetSession`，直到 success/failed/cancelled/timeout。
- success 时返回 session id 和 session result markdown。

### 4. `GeneratePlan` 改为两阶段

- 阶段 A：读取并校验 plan、目标文档、来源、模板和图表，准备 agent request，不创建 proposal。
- 阶段 B：如果 runner 存在，运行 agent 并取得 preview markdown；runner 不存在则跳过。
- 阶段 C：事务内重新读取/校验 plan 与目标文档，创建 proposal；如 apply_mode=auto 则自动 apply。

这样避免长时间持有数据库事务，同时保留 base revision 冲突检测。

### 5. session id 贯穿 proposal 与 revision

- proposal 创建时写入 `SessionID`。
- `applyPendingProposalWithTx` 创建 revision 时复制 `foundProposal.SessionID`。

## 回滚方案

- 删除 runner 注入即可回到规则 fallback。
- HTTP API shape 未变，前端无需回滚。

## 验证方案

- `go test ./pkg/api/doccreation ./pkg/agent`
- 继续跑 Stage 2 后端 smoke，确认无 agent runtime fallback 仍兼容。
