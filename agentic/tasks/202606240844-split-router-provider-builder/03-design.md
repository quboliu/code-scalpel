# 03 方案设计

## 文档信息

- Task ID: 202606240844-split-router-provider-builder
- 需求标题: 拆分 Router 中的 LLM provider 构建责任
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 把 provider registry 构建从 HTTP router 主流程中分离。
- 把 generation 到 agent 的 LLM adapter 从 router 文件中分离。
- 保持 package 内部未导出 API，避免在重构期提前固化公共接口。
- 用聚焦单元测试锁住 provider 注册与绑定行为。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅抽出 provider builder 和 adapter，仍留在 `pkg/api` package 内 | 改动小、行为风险低、无需跨 package 暴露内部类型 | 还没有完全拆完 agent runtime 和 render proxy | 是 |
| B | 一次性抽出 provider builder、agent runtime builder、surface handler builder、render proxy builder | 文件职责更彻底 | 改动面过大，验证成本高，容易混入行为变化 | 否 |
| C | 新建独立 `pkg/api/providers` 子包 | 边界更显式 | unexported adapter 与 router 共享成本变高，当前阶段过早固化 API | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `pkg/api` 内新增 provider builder，接收 `GenerationConfig` 并返回 `ProviderRegistry` 与首个可用 generation provider。
- 在 `pkg/api` 内新增 LLM adapter 文件，承载 `agentLLMAdapter` 与 message 转换逻辑。
- router 只保留 builder 调用和 agent engine/tool registry 注入，不再内联 provider 构建细节。
- 保留现有 `registerLLMProvider` 的 warn-only 语义。

### 3.2 选择理由

- 当前目标是拆清组合根，不是重写 agent runtime。
- 同 package 拆文件能减少 import/API 暴露风险。
- 独立 builder 可直接测试，给后续更大拆分提供保护。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 拆出 adapter 与 provider builder | AFK | — | US-1、US-3 | `go test ./pkg/api/...`、`go build ./cmd/server` |
| S-2 | 补 provider builder 单元测试 | AFK | S-1 | US-2 | 新测试覆盖注册、默认 provider、组件绑定 |
| S-3 | 更新任务文档并提交推送 | AFK | S-1、S-2 | US-3 | `git status`、commit、push |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | provider registry builder | 从 `registerV1Routes` 迁出 provider 构建 |
| 代码（模块/接口级） | LLM adapter | 从 router 文件迁出 generation-agent 转换 |
| 接口 | 无 | 不改变 HTTP/API |
| 配置 | 无 | 不新增、不删除配置 |
| 部署 | 无 | 不改变部署 |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 外部行为保持一致。

### 6.2 数据结构变更

- 不改变数据库或外部 schema。
- 新增 package 内部 builder 返回结构，仅供 `pkg/api` 内使用。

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
| provider 顺序或默认值漂移 | LLM 调用 provider 改变 | 测试断言首个 provider 与 default provider | Go test |
| 组件绑定行为漂移 | agent 子组件使用错误 provider | 测试断言 `ForComponent` | Go test |
| adapter 迁移遗漏 import 或接口断言 | 编译失败或 streaming/tool use 能力丢失 | 保留编译期断言并跑 server build | Go build |

## 9. 回滚方案

### 9.1 回滚条件

- Go 测试或 server build 无法通过。
- 发现 provider 默认顺序、绑定或可用性语义被改变。

### 9.2 回滚步骤

1. 回退本次 commit。
2. 重新运行 Go 测试与 server build。
3. 如需继续拆分，缩小到只移动 adapter 或只移动 builder。

### 9.3 回滚影响

- 回滚仅影响代码组织，不涉及数据或部署状态。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server ./cmd/server`

### 10.2 测试验证

- `go test ./pkg/api/...`
- `go test ./pkg/agent/...`

### 10.3 冒烟验证

- 本切片不启动服务做 HTTP 冒烟，因没有接口行为变化；用构建与单元测试覆盖结构迁移风险。

### 10.4 监控观察点

- provider registry 注册数量。
- component binding 指向。
- agent runtime 对 tool_use 与 streaming 的接口支持。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅拆 provider builder、adapter 与必要测试。
- 需补充事项: 后续 R5 再考虑 agent runtime builder / render proxy builder。
