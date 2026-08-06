# 03 方案设计

## 文档信息

- Task ID: 202606080157-composer-result-projection
- 需求标题: Composer Result Projection Module
- 日期: 2026-06-08
- 负责人: Codex

## 1. 设计目标

- 提升 `composerctx.Result` 的消费 Depth，让文本投影成为 `composerctx` 的 Interface 能力。
- 缩窄 Agent / Draw Adapter 的 Implementation。
- 保持 surface-specific 差异清楚，不做过度统一。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 继续保留各 surface 手工投影 | 无改动风险 | 重复和漂移继续存在 | 否 |
| B | 把所有 surface 投影都搬进 `composerctx`，包括 Doc Plan merge 和 Draw event | 统一彻底 | 会把 surface 语义塞进共享 Module，降低 Locality | 否 |
| C | 只抽通用文本投影和命令结果消费，surface 保留事件/Plan 差异 | 风险低，Depth 提升明显 | 仍需少量 Adapter 代码 | 是 |

## 3. 最终方案

### 3.1 方案说明

在 `pkg/composerctx` 内新增 projection 能力：

- `RenderReferenceContext(result, refs)`：按输入引用顺序渲染 handle 与 inline block。
- `ProjectionItems(result, refs)` 或等价内部结构：让 Draw 能知道哪些引用成功投影，从而发 inspector event。
- `RenderCommandInstruction(command, style)` 或小型 helper：集中命令 prompt 的基本包装，surface 可选择自己的外壳。

迁移：

- Agent 使用 `composerctx` 渲染引用上下文，保留 composed query marker 与 display metadata 反投影。
- Draw 使用 `composerctx` 渲染引用上下文，并只为成功投影的 input ref 发 inspector event。
- Draw `buildDrawSystemPrompt` 通过 `composerctx.Resolve(..., command)` 的 `Command` 结果读取 prompt，不再单独查 skill。
- Doc 保留 `PlanEffects` merge 与错误映射，只可复用命令结果。

### 3.2 选择理由

- 通用规则集中在一个 Module，有 Locality。
- Agent / Draw Adapter 仍保有真正的 surface 差异，不破坏现有行为。
- 第一切片风险可通过聚焦测试控制。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 `composerctx` Result Projection | AFK | — | US-1, US-3 | `go test ./pkg/composerctx` |
| S-2 | Cody/code-agent Adapter 迁移 | AFK | S-1 | US-1, US-2 | `go test ./pkg/agent` |
| S-3 | Draw Adapter 迁移并移除重复 command lookup | AFK | S-1 | US-1, US-2 | `go test ./pkg/api/drawchat` |
| S-4 | Doc Workbench 兼容复核 | AFK | S-1 | US-3 | `go test ./pkg/api/doccreation` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `pkg/composerctx` 新增 projection | 集中引用上下文投影 |
| 代码（Adapter） | Agent / Draw 使用共享投影 | 删除重复分组与渲染 helper |
| 代码（命令） | Draw 不再单独查 skill prompt | 命令读取由 resolver 拥有 |
| 接口 | 无 HTTP 变更 | 对外兼容 |
| 文档 | 本任务文档 | 记录分析、设计、验证 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无 HTTP 路径变更。
- 请求: 无变更。
- 响应: 无变更。
- 兼容性: 完全兼容。

### 6.2 数据结构变更

- 无数据库 schema 变更。
- 新增 Go 内部投影类型或函数。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 是。
- 数据兼容: 是。
- 部署兼容: 是。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 文本 marker 变化导致 Cody display metadata 失效 | 历史消息展示膨胀 | 保留 `【本轮命令指引】` / `【本轮引用的资源】` / `【用户问题】` marker | `TestDisplayTextAndMetadataFromComposedQuery` |
| Draw inspector event 数量变化 | 前端 inspector 显示异常 | Projection 返回成功输入引用，Draw Adapter 继续自行发 event | Draw references test |
| command prompt 可见性回归 | 越权使用私有 skill | 继续统一走 resolver owner/system 查询 | command prompt tests |

## 9. 回滚方案

### 9.1 回滚条件

- 聚焦测试失败且无法快速修复。
- 发现 prompt 注入形态发生非预期变化。

### 9.2 回滚步骤

1. 回退本任务 commit。
2. 恢复 Agent / Draw 本地渲染 helper。
3. 重新执行聚焦测试。

### 9.3 回滚影响

- 无数据影响。

## 10. 验证方案

### 10.1 构建验证

- `go test` 聚焦包会完成编译验证。

### 10.2 测试验证

- `go test ./pkg/composerctx ./pkg/agent ./pkg/api/drawchat ./pkg/api/doccreation`

### 10.3 冒烟验证

- 本切片不改前端，不做 live 前端冒烟。

### 10.4 监控观察点

- Cody / code-agent 带 `@` 和 `/` 的 prompt 注入是否仍有引用与命令段。
- Draw 带 `@` 的 inspector event 是否仍出现。
- Draw `/` 命令是否仍注入 system prompt。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 通用文本 Projection + Draw command lookup 收敛。
- 需补充事项: Agent trajectory projection、Conversation display projection 留作后续候选。
