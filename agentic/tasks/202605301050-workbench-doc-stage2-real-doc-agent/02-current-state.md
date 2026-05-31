# 02 现状分析

## 当前实现

- `pkg/api/doccreation/service.go`
  - `GeneratePlan` 当前注释为 deterministic MVP proposal。
  - 当前实现会在同一个事务中校验 plan、创建目标草稿、渲染 `renderProposalPreview`，再创建 `document_change_proposals`。
  - `patch_json.generated_by` 固定为 `doc_creation_mvp`。
  - proposal 的 `session_id` 为空。
- `pkg/api/doccreation/handler.go`
  - `GeneratePlan` 只调用 `service.GeneratePlan(userID, planID)`，没有传 request context。
- `internal/bootstrap/seed_skills.go`
  - 已 seed `doc_creation_agent` 和 `doc_change_proposer` 两个 doc namespace system skill。
  - 当前注释仍说明 MVP 使用 deterministic proposal generator。
- `pkg/agent/engine.go`
  - `RunSkill` 能启动 skill session，但要求传 project id。
  - Doc Creation 支持无项目计划；直接复用 `RunSkill` 会把无项目会话硬绑定到空 project，不符合 PRD。

## 已具备基础

- `DocumentChangeProposal` 和 `DocumentRevision` 已有 `SessionID` 字段。
- proposal apply 路径已有 revision 写入点。
- agent session/steps 查询接口已经存在。
- doc namespace skill 已经 Tack 可见且 system readonly/copy inherit 已闭环。

## 缺口

- `GeneratePlan` 没有启动 agent session。
- proposal preview 没有使用 agent 输出。
- apply 后 revision 没有继承 proposal 的 `session_id`。
- service 没有 context 参数，无法对 agent 等待过程做 request-level cancellation。
- agent engine 缺少无 project 的 document skill 启动入口。

## 影响范围

- 后端 API 行为增强，HTTP response shape 不变。
- 新增真实 agent session 后，前端已有 `session_id` 字段可自然接入 trace 展示。
- 无 agent runtime 的 dev/smoke 环境保留 fallback，避免部署依赖突增。
