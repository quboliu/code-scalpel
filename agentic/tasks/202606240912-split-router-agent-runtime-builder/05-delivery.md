# 05 交付总结与闭环

## 文档信息

- Task ID: 202606240912-split-router-agent-runtime-builder
- 需求标题: 拆分 Router 中的 Agent runtime 装配责任
- 日期: 2026-06-24
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 新增 Agent runtime builder，集中装配 provider registry 输出、ToolRegistry、Agent Engine、Conversation memory、Compactor、Draw/Cody/Doc/QA surface 注入、Routine scheduler。
- `router.go` 只保留 `r.registerAgentRuntime(...)` 调用和 deps 显式传入。
- `fileTreeAdapter` 从 router 文件迁入 runtime builder 文件。

### 2. 为什么这么改

- Router 的 interface 应该服务 HTTP 路由与 service/handler 编排，不应该暴露 Unified Agent Harness 的内部装配细节。
- Agent runtime 装配集中后，后续继续拆 Routine builder、QA builder 或 tool registry builder 时，改动 Locality 更好。
- 同 package 内迁移不新增公共 interface，风险低。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/api/router.go` | 修改 | 移除 runtime 长装配块，改为调用 `registerAgentRuntime` |
| `pkg/api/agent_runtime_builder.go` | 新增 | 承载 Agent runtime / ToolRegistry / Routine / QA / surface wiring |
| `agentic/tasks/202606240912-split-router-agent-runtime-builder/*` | 新增 | 任务分析、设计、验证、交付与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 否。
- 详情: 保持现有配置读取语义。

#### 4.2 接口变更

- 是否有: 否。
- 详情: 无 HTTP/API contract 变化。

#### 4.3 数据变更

- 是否有: 否。
- 详情: 无 schema、数据迁移、缓存或对象存储变更。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要，但风险低；本次是同 package 组织迁移。

#### 5.2 回滚方式

- 回退本次 commit，然后重跑 `go test ./pkg/api/...`、`go test ./pkg/agent/...` 与 server build。

### 6. 已知限制

- 未继续拆 Routine builder、QA builder、render proxy builder。
- 未做真实 live server 冒烟；本切片用构建和测试覆盖迁移风险。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| Router 主流程变薄 | 完成 | `router.go` 从 646 行降到 448 行 |
| Agent runtime 装配集中 | 完成 | 新增 `agent_runtime_builder.go` |
| 行为兼容 | 完成 | 无 API、配置、数据变更 |
| 验证闭环 | 完成 | Go 测试、关键 surface 子集测试、server build 通过 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | `registerV1Routes` 只调用 `registerAgentRuntime` |
| AC-2 | 满足 | builder 承载 runtime/tool/surface/Routine/QA wiring |
| AC-3 | 满足 | `go test ./pkg/api/...`、`go test ./pkg/agent/...`、server build 通过 |
| AC-4 | 满足 | 任务文档与 commands 已落盘，提交推送作为本任务收尾执行 |

### 9. 验证证据汇总

- `go test ./pkg/api/...` 通过。
- `go test ./pkg/agent/...` 通过。
- `go test -count=1 ./pkg/api ./pkg/api/agent ./pkg/api/cody ./pkg/api/routine ./pkg/api/graph ./pkg/api/drawchat ./pkg/api/doccreation` 通过。
- `go build -o /tmp/code-scalpel-server ./cmd/server` 通过。
- `git diff --check` 通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| Runtime builder 仍包含 Routine 与 QA 子块 | 后续演进仍需读同一文件 | 否 | 下一切片可拆 `routine_runtime_builder.go` 或 `qa_runtime_builder.go` |
| Render proxy 仍在 router | router 仍有非路由实现细节 | 否 | 后续拆 render proxy builder |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 开发期可合入。
- 发布条件: 本地测试与 build 已通过。
- 灰度建议: 不需要灰度；无运行时 contract 变化。
- 监控观察点: agent/cody/routine route 访问、Routine scheduler 启动、QA tool-use 运行、Draw/Doc agent session。

### 12. 后续待办

- 可继续拆 Routine runtime builder 或 QA runtime builder。
- 可拆 render proxy。
- 可启动 Graph read-model seam 切片。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
