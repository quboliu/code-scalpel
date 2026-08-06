# 03 方案设计

## 文档信息

- Task ID: 202606240912-split-router-agent-runtime-builder
- 需求标题: 拆分 Router 中的 Agent runtime 装配责任
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 让 `router.go` 的 `registerV1Routes` 保持路由编排视角，不承载 Agent Harness 内部装配细节。
- 新增 package 内部 builder Module，集中 runtime、tool registry、surface injection、Routine、QA wiring。
- 保持行为兼容，不提前改 `pkg/agent` 公共 interface。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 同 package 新增 `registerAgentRuntime` method + deps struct | 改动小、无跨 package API 暴露、可保留装配顺序 | builder interface 仍偏具体 | 是 |
| B | 新建 `pkg/api/agentruntime` 子包 | seam 更显式 | 需要暴露大量 service 类型或接口，当前阶段过早 |
| C | 直接重构 `pkg/agent` runtime interface | 深化彻底 | 影响面大，会混入行为变更 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `pkg/api` 内新增 `agent_runtime_builder.go`。
- 定义 package 内 `agentRuntimeDeps`，显式承载 router 已创建的服务和 handler 注册所需参数。
- `router.go` 在普通 handler 注册完成后，只调用 `r.registerAgentRuntime(rg, authMiddleware, deps)`。
- 将 `fileTreeAdapter` 一并迁入 runtime builder 文件，因为它只服务 graph tools。
- 保持 provider builder、ToolRegistry 注册、Routine、QA、Draw/Cody/Doc 注入顺序不变。

### 3.2 选择理由

- 同 package 内迁移能通过编译保障行为一致，避免过早设计公开 interface。
- deps struct 让 router 与 Agent runtime 的 seam 明确：router 提供已建好的 surface 服务，builder 负责装配 harness。
- 这个切片通过删除 router 中的长实现块提高 Locality，也为后续拆 Routine builder / QA builder 留空间。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 抽出 agent runtime builder | AFK | — | US-1、US-2 | `go test ./pkg/api/...` |
| S-2 | 迁移 fileTreeAdapter | AFK | S-1 | US-2 | `go test ./pkg/api/...` |
| S-3 | 验证、文档、提交推送 | AFK | S-1、S-2 | US-3 | Go 测试、server build、git push |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Agent runtime builder | 从 router 主流程迁出 runtime/tool/surface wiring |
| 代码（模块/接口级） | fileTreeAdapter | 从 router 迁到 runtime builder 文件 |
| 接口 | 无 | 不改变 HTTP/API |
| 配置 | 无 | 不改变 env/config |
| 部署 | 无 | 不改变部署 |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 保持。

### 6.2 数据结构变更

- 新增 package 内部 deps struct，不影响外部数据结构。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 保持。
- 前端兼容: 无影响。
- 数据兼容: 无影响。
- 部署兼容: 无影响。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 路由注册漏掉 agent/cody/routine | 对应入口 404 | 保持原调用迁移，跑 API 测试与 server build | route tests / build |
| Routine scheduler 字段未设置 | 后台 Routine 不启动 | builder 内继续写 `r.routineScheduler` | 启动日志 / Routine Run |
| QA runner 未注入 | Graph QA 退化或失败 | 保留 `SetUnifiedQARunner` | QA tool/use logs |
| tool registry 注册顺序变化 | skill allowlist 或工具可见性漂移 | 只搬迁，不重排 | agent tool call logs |

## 9. 回滚方案

### 9.1 回滚条件

- Go 测试或 server build 失败且无法在本切片内修复。
- 发现 runtime 注入行为与迁移前不一致。

### 9.2 回滚步骤

1. 回退本次 commit。
2. 重新运行 `go test ./pkg/api/...`、`go test ./pkg/agent/...` 与 server build。
3. 若继续推进，缩小到只迁移 `fileTreeAdapter` 或只迁移部分 helper。

### 9.3 回滚影响

- 仅回退代码组织；不涉及数据、配置或部署状态。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server ./cmd/server`

### 10.2 测试验证

- `go test ./pkg/api/...`
- `go test ./pkg/agent/...`

### 10.3 冒烟验证

- 本切片不启动服务做 HTTP 冒烟；无 contract 变化，用构建与测试覆盖迁移风险。

### 10.4 监控观察点

- agent/cody/routine route 注册。
- Routine scheduler 启动。
- Graph QA unified runner。
- ToolRegistry 注册日志和 tool_use 错误。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只迁移 Agent runtime/tool registry/surface wiring 代码。
- 需补充事项: 后续可再拆 Routine builder、QA builder、render proxy builder。
