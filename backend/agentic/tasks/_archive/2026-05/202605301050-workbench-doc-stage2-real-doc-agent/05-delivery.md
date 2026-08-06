# 05 交付总结

本阶段完成 Workbench Doc Stage 2 真实 Doc Agent 生成链路的后端闭环：`GeneratePlan` 已从固定 deterministic stub 升级为 agent-runtime-aware proposal 生成。生产环境注入 agent engine 后会启动 `doc_creation_agent`，等待 session 成功，把 agent result 写入 proposal preview，并把 `session_id` 贯穿到 proposal 和 apply 后 revision。

## 实施内容

- `pkg/agent/engine.go`
  - 新增 `RunSkillGlobal`，支持无单一 project 的 document skill session。
- `pkg/api/doccreation/agent_runner.go`
  - 新增 Doc Agent runner 抽象与 agent engine adapter。
  - adapter 会启动 `doc_creation_agent` 并等待 session 成功。
- `pkg/api/doccreation/service.go`
  - 新增 `WithDocAgentRunner`。
  - `GeneratePlan` 改为 agent runner 优先；无 runner 时透明 fallback。
  - proposal 写入 `session_id`、`generated_by`、`agent_skill_slug`。
  - apply 后 revision 继承 proposal `session_id`。
- `pkg/api/doccreation/handler.go`
  - `GeneratePlan` 传入 request context，支持 agent 等待取消。
- `pkg/api/router.go`
  - agent engine 可用时为 doc creation service 注入 `NewEngineDocAgentRunner`。
- `pkg/api/doccreation/service_test.go`
  - 新增 fake runner contract test。
  - 补充 revision session id 继承测试。
- `pkg/agent/engine_test.go`
  - 新增 `RunSkillGlobal` 无 project session 测试。
- `pkg/agent/engine_recovery_test.go`
  - 测试库 schema 对齐模型，将 `agent_sessions.project_id` 改为可空。

## 闭环结论

- Stage 2：已完成后端标准闭环。
- 保留边界：本机 smoke 栈没有完整 agent runtime/LLM，因此未做真实外部 LLM live run；生产路径已由 adapter + fake runner contract + engine session 测试覆盖。
- 下一阶段：Stage 3 proposal/Markdown AST patch，深化结构化 patch、预览应用和冲突语义。
