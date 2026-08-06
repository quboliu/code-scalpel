# 01 需求分析

## 文档信息

- Task ID: 202606080157-composer-result-projection
- 需求标题: Composer Result Projection Module
- 日期: 2026-06-08
- 负责人: Codex
- 关联需求/工单: `$improve-codebase-architecture`；Composer Context Resolution 后续 deepening；两个 Explore 子代理结果

## 1. 需求背景

### 1.1 业务背景

上一轮已将 `@` 引用与 `/` 命令的解析、水合、预算和可见性规则集中到 `pkg/composerctx`。Cody/code-agent、Draw、Doc Workbench 已接入该 Module，但解析结果的消费投影仍由各 surface 手工完成。

### 1.2 触发原因

两个只读 Explore 子代理都独立指出：`composerctx.Result` 到 agent query、Draw prompt、Doc Plan 的 Adapter 仍偏 Shallow。尤其是 Cody/code-agent 与 Draw 重复实现了 handle / inline block 分组、按输入引用顺序渲染、空正文 / 截断 / budget 省略文案等规则。

### 1.3 当前痛点

- Agent 与 Draw 的引用上下文文本渲染几乎同构，重复 Implementation 明显。
- 命令 prompt 的包装文案散落：Agent 用“本轮命令指引”，Doc 用“命令指令”，Draw 仍自己查 skill prompt。
- `composerctx.Result` 的 Interface 要求调用方知道太多投影细节，Depth 停在 resolver，消费侧 Locality 不足。

## 2. 目标与非目标

### 2.1 目标

- 在 `pkg/composerctx` 中加深 Result Projection 能力，集中通用引用上下文渲染。
- 让 Cody/code-agent 与 Draw 复用同一套文本投影规则。
- 让 `/` 命令 prompt 读取继续由 resolver 拥有，减少 Draw 对 skill 表的重复读取。
- 保留各 surface 真正差异：Draw inspector event、Doc Plan merge、Doc 错误映射、surface-specific prompt 外壳。

### 2.2 非目标

- 不改变 `Resolver.Resolve` 的资源可见性规则。
- 不改变前端结构化 payload。
- 不改变 HTTP 请求/响应字段。
- 不把 Doc PlanEffects 迁到通用文本投影里。
- 不处理更大的 Agent Harness / trajectory projection 候选。

## 3. 用户故事（User Stories）

1. 作为维护者，我希望 `composerctx.Result` 的通用文本渲染集中在一个 Module，以便新增 `@` kind 或调整 budget 文案时不用同步 Cody 和 Draw 两处。
2. 作为 Draw / Cody Adapter 维护者，我希望 surface Adapter 只处理自己的事件或 prompt 外壳，以便减少对 composer Implementation 细节的了解。
3. 作为测试维护者，我希望通过 `pkg/composerctx` 的 Interface 测试投影行为，以便减少每个 surface 的重复字符串测试。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续 `$improve-codebase-architecture`。
- 系统输入: `composerctx.Result`、structured `Reference`、`CommandResult`。
- 依赖输入: 现有 Cody/code-agent、Draw、Doc Workbench Adapter 行为。

### 4.2 输出

- 页面/接口输出: 无变更。
- 数据输出: 无 schema 变更。
- 日志/指标输出: 无新增运行时日志。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/composerctx`
- `pkg/agent`
- `pkg/api/drawchat`
- `pkg/api/doccreation`

### 5.2 涉及接口

- 仅 Go 内部 Interface 变化。
- HTTP API 不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无。

### 5.5 涉及部署/运维

- 无。

## 6. 约束条件

- 技术约束: 输出文本应保持与现有 prompt 注入形态等价，避免影响模型行为。
- 兼容性约束: Cody display metadata 的反解析仍需兼容现有 composed query marker。
- 安全/权限约束: 命令 prompt 可见性仍必须走 resolver 的 owner/system 校验。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 投影文案变化影响模型行为 | Agent 回复质量波动 | 中 | 保持 marker 与主体文案等价，聚焦测试锁字符串片段 |
| Draw inspector event 与文本投影混淆 | 事件丢失或误发 | 低 | 共享 Module 只返回投影项；Draw Adapter 自己发 event |
| Doc Plan merge 被过度抽象 | 领域边界变糊 | 低 | Doc 只复用 command prompt 结果，不把 PlanEffects 文本化 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 通用 Projection Module 有测试 | `go test ./pkg/composerctx` 覆盖顺序、handle、inline、empty、truncated、omitted | US-1, US-3 |
| AC-2 | Agent 与 Draw 去除重复分组/渲染 Implementation | 相关 Adapter 调用 `composerctx` Projection，不再各自维护同构 helper | US-1, US-2 |
| AC-3 | Draw 命令 prompt 不再重复查 skill | Draw 通过 resolver 的 `Command` 结果消费 `/` 命令 | US-2 |
| AC-4 | 聚焦测试通过 | `go test ./pkg/composerctx ./pkg/agent ./pkg/api/drawchat ./pkg/api/doccreation` 成功 | US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，用户已要求持续推进。
- 是否存在阻塞: 无。
