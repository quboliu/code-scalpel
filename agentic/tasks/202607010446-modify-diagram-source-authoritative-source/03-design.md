# 03 方案设计

## 文档信息

- Task ID: 202607010446-modify-diagram-source-authoritative-source
- 需求标题: modify_diagram_source 的 current_source 改为服务端权威读取
- 日期: 2026-07-01
- 负责人: Codex

## 1. 设计目标

- 让服务端持久化 `DiagramSet.Source` 成为 `modify_diagram_source` 的默认权威当前源码。
- 保持旧调用兼容：没有可用 `diagram_set_id` 时仍可用 `current_source`。
- 降低 LLM tool-call token 消耗和复制大文档造成的幻觉风险。
- 用单元测试锁住“污染参数不应覆盖服务端权威 source”的行为。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 XML 校验器里识别重复 id 后尝试查 DB source 修复 | 对事故表象有缓解 | 只覆盖 drawio XML，仍让模型复制大源码，且把权威源逻辑放错层 | 否 |
| B | `Execute()` 开头统一解析 current：优先 DB source，失败回退参数 | 所有引擎与 drawio 分支共用；最小改动；复用现有权限与服务 | 需要调整参数 schema 与校验 | 是 |
| C | 前端或 agent loop 注入 `current_source`，不让模型生成 | 可减少模型复制 | 需要改前端/agent 编排，范围更大；服务端仍需权威兜底 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `resolveCurrentSource(ctx, args) string`。
- 解析顺序:
  1. 读取 `diagram_set_id`。
  2. 若 `DiagramService` 存在、ID 可解析、context 有 actor user id，则调用 `DiagramService.Get(userID, diagramID)`。
  3. 若返回 row 非 nil 且 `strings.TrimSpace(row.Source) != ""`，返回 `row.Source`。
  4. 任一条件失败或查询错误，返回 `stringArg(args, "current_source")`。
- `Execute()` 用 `current := t.resolveCurrentSource(ctx, args)` 替代直接读取参数。
- `Parameters()` 将 `current_source.Required` 改为 false，并更新 `current_source` 与 `diagram_set_id` 说明。
- `Validate()` 改为 `current_source` 和 `diagram_set_id` 至少一个非空；其它校验保持不变。
- drawtools 全局搜索确认没有其它工具要求模型复制“当前完整源码”并且可通过 `diagram_set_id` 回读；若发现同类路径，按同一原则处理。

### 3.2 选择理由

- 权威源逻辑放在工具执行入口，覆盖 drawio cell_patches、drawio direct、drawio IR 和通用 DSL 修改。
- 失败静默回退与 `resolveCurrentIR()` 风格一致，不把服务端读取异常放大成工具失败。
- 不改 HTTP API、不改 DB schema、不碰前端，风险最小。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 工具契约与校验放宽 | AFK | — | US-2, US-3 | 单测验证参数 Required 与 Validate 行为 |
| S-2 | 服务端权威 source 解析 | AFK | S-1 | US-1, US-3 | 单测构造 DB source 与污染参数，断言结果基于 DB |
| S-3 | 同类模式检查与回归验证 | AFK | S-2 | US-4 | `rg` 搜索记录、相关包测试、`go build ./...` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `modify_diagram_source` 当前源码解析 | 新增服务端权威读取与回退 |
| 接口 | Agent tool 参数 schema | `current_source` 由必填改可选；说明更新 |
| 配置 | 无 | 不改 runtime config |
| 部署 | 无 | 不改部署脚本 |
| 文档 | 任务文档 | 记录分析、设计、验证与闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: Agent internal tool schema `modify_diagram_source`。
- 请求: `current_source` 从必填改可选；`diagram_set_id` 明确作为服务端读取当前源码和 IR 的首选输入。
- 响应: 不变。
- 兼容性: 向后兼容旧调用；仍接受 `current_source`。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 旧调用只传 `current_source` 仍可工作。
- 前端兼容: 不改前端和 tool result。
- 数据兼容: 只读现有 `diagram_sets.source`。
- 部署兼容: 无迁移或环境变量要求。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| `diagram_set_id` 指向不可见图 | 读取失败并回退参数 | 使用现有 `DiagramService.Get` 权限过滤 | tool error 中是否仍有 current_source 缺失 |
| DB source 空串 | 后续分支可能处理空 source | 空 source 不作为权威值，回退参数 | 单测覆盖回退函数可选 |
| LLM 不传 `current_source` 且传错 `diagram_set_id` | Validate 通过但 Execute 可能用空 current | 这是新契约允许的失败边界；服务端按旧行为错误显现，不越权 | 工具执行错误率 |

## 9. 回滚方案

### 9.1 回滚条件

- 发布后发现有合法调用因 `diagram_set_id` 回读 source 而生成错误修改，且回退逻辑无法覆盖。

### 9.2 回滚步骤

1. 回退本任务对 `modify_source.go` 和对应测试的代码改动。
2. 恢复 `current_source.Required: true` 和旧 Validate。
3. 重跑相关测试与构建。

### 9.3 回滚影响

- 会重新暴露模型复制大源码的失败模式，仅适合作为临时止血。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`

### 10.2 测试验证

- `go test ./pkg/agent/tools/drawtools`
- 必要时追加更窄的单测命令辅助红绿验证。

### 10.3 冒烟验证

- 单元测试通过 `cell_patches` 路径模拟真实小范围修改，验证权威 source 优先。

### 10.4 监控观察点

- `modify_diagram_source` 工具错误率。
- drawio XML duplicate id 校验错误是否下降。
- Agent step timeout 是否下降。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只改 backend drawtools 工具与测试。
- 需补充事项: 完成后更新 `04-verification.md` 与 `05-delivery.md`。
