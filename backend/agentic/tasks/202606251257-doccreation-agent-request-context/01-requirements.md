# 01 需求分析

## 文档信息

- Task ID: 202606251257-doccreation-agent-request-context
- 需求标题: 收拢 Doc Agent request context
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续重构 `doccreation`，减少 Plan 生成 Proposal 路径的重复上下文读取知识

## 1. 需求背景

上一轮已经把 Plan Proposal draft 的准备收进私有 Module。当前 `prepareDocAgentRequest` 仍独立读取 Plan、source project IDs、diagram set IDs、target Document、current Revision 和 template fallback，与 Proposal draft 路径存在重复领域知识。

## 2. 目标与非目标

### 2.1 目标

- 新增包内私有 Doc Agent request context Module，集中 agent request 所需上下文读取。
- 让 `prepareDocAgentRequest` 只负责 context 准备与 request 装配。
- 复用现有 Plan generation context 规则，减少 source project / diagram / template 读取分叉。
- 保持 Doc Agent runner Interface 和 request 字段不变。

### 2.2 非目标

- 不改变 `DocAgentRunner` / `DocAgentRequest` 公开给 Adapter 的 Interface。
- 不改变 Doc Agent prompt/input 结构。
- 不改变 HTTP/API/DTO。
- 不改变数据库 schema。
- 不处理前端 warning、依赖漏洞或 Node engine 告警。

## 3. 用户故事

1. 作为维护者，我希望 Doc Agent request 的上下文读取集中在一个 Module，避免 Plan context 规则在多处漂移。
2. 作为维护者，我希望 `prepareDocAgentRequest` 的 Implementation 更短，后续改 template fallback 或 diagram refs 时有更好的 Locality。
3. 作为产品使用者，我希望 Doc Agent 生成 Proposal 的输入不回归，尤其是 bound template fallback、current Revision、source projects 和 diagram IDs。

## 4. 输入与输出

### 4.1 输入

- user ID
- plan ID
- GORM DB handle

### 4.2 输出

- Doc Agent request context
- Doc Agent request

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation/agent_request.go`
- `pkg/api/doccreation/plan_generation_context.go`
- `pkg/api/doccreation/agent_request_test.go`
- `pkg/api/doccreation/service_generation_test.go`

### 5.2 涉及 Interface

- 仅新增包内私有 Interface。
- `DocAgentRequest` Interface 不变。
- 外部 HTTP/API/DTO Interface 不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- 本切片只读 Plan、Document、Revision、Template、DiagramSet、Project。

### 5.5 涉及部署/运维

- Go 后端包内重构。验证通过后按需重建 `server` 并做最小浏览器冒烟。

## 6. 约束条件

- 不引入 repository Adapter；当前没有多 Adapter，新增 seam 仅为包内私有。
- 不能改变 no target Plan 时 agent request 使用临时空 Document 的行为。
- 不能改变 Plan template 优先、Document bound template fallback 的顺序。
- 不能改变 source project IDs 与 diagram set IDs 的去重和权限校验。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| bound template fallback 丢失 | Agent 少拿写作范式 | 中 | 运行 `TestPrepareDocAgentRequestUsesBoundTemplateWhenPlanHasNoTemplate` |
| diagram IDs 变更 | Agent 输入缺图集上下文 | 中 | 复用 `findDiagramReferencesWithDB` 并派生 IDs |
| no target Document 行为变化 | 创建类 Plan agent 输入异常 | 中 | 增补或复用 GeneratePlan 测试 |
| current Revision 丢失 | rewrite prompt 缺当前 Revision | 低 | 既有 GeneratePlan Doc Agent 测试覆盖 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | request context Module | `prepareDocAgentRequest` 不再直接读取所有上下文细节 | 1,2 |
| AC-2 | template fallback 保持 | Plan 无 template 时仍使用 Document bound template | 3 |
| AC-3 | request 字段保持 | Doc Agent request 中 Plan、Document、Revision、source projects、diagram IDs、operation type 不变 | 3 |
| AC-4 | 回归验证 | `go test -count=1 ./pkg/api/doccreation` 与相关包测试通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按持续重构目标推进。
- 是否存在阻塞: 无。
