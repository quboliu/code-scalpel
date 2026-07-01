# 01 需求分析

## 文档信息

- Task ID: 202607010446-modify-diagram-source-authoritative-source
- 需求标题: modify_diagram_source 的 current_source 改为服务端权威读取
- 日期: 2026-07-01
- 负责人: Codex
- 关联需求/工单: 用户对话任务

## 1. 需求背景

### 1.1 业务背景

Draw Agent 修改既有图时通过 `modify_diagram_source` 工具把修改后的完整源码送回画布。现有工具要求模型把当前源码完整放进 `current_source` 参数；drawio XML 可达几十 KB，复制成本高，也容易被模型改写、重复或截断。

### 1.2 触发原因

已确认事故中，21KB drawio XML 的一次小范围颜色修改请求里，模型第一次 tool-call 将一个 `<mxCell id="e8" .../>` 原样复制了两遍。工具 XML 校验正确拒绝重复 id，但模型误以为真实图数据有问题，随后尝试全图 LLM 重写并撞上 60s step timeout。数据库中持久化 source 从未损坏，问题源于模型复制 `current_source` 时污染了输入。

### 1.3 当前痛点

- `current_source` 是必填 LLM 参数，迫使模型复制大文档。
- `Execute()` 直接信任模型参数，没有优先读取服务端持久化的真实 `DiagramSet.Source`。
- 校验层只能发现污染后的 XML 异常，不能消除模型复制大文档这个失败模式。

## 2. 目标与非目标

### 2.1 目标

- `modify_diagram_source` 在有 `diagram_set_id` 时优先从 `DiagramService.Get()` 读取持久化 `Source` 作为权威当前源码。
- 服务端读取失败、ID 缺失、ID 解析失败、无 actor、返回空 source 时静默回退到模型传入的 `current_source`。
- `current_source` 工具参数改为非必填，并更新说明，降低模型复制大源码的概率。
- `Validate()` 放宽为 `diagram_set_id` 与 `current_source` 至少一个非空。
- 检查 drawtools 是否还有同类强制复制整份当前源码的模式；若存在且可从服务端读取，一并修复。
- 增加单元测试，证明模型传入污染源码时服务端权威源码优先。
- 跑通相关测试与 `go build ./...`。

### 2.2 非目标

- 不改前端。
- 不重构 Draw Agent 或工具注册系统。
- 不改变 diagram set 的数据库结构或 HTTP API。
- 不改 drawio XML 校验规则或 LLM 全量重写逻辑。
- 不自动提交 commit。

## 3. 用户故事（User Stories）

1. 作为画图用户，我希望修改已保存图时系统使用服务端最新源码，以便小改动不会因为模型复制大 XML 出错而失败。
2. 作为 Draw Agent，我希望有 `diagram_set_id` 时无需重复传整份源码，以便降低 tool-call token 消耗和参数污染风险。
3. 作为后端维护者，我希望服务端权威读取失败时仍能兼容旧参数，以便不破坏没有 `diagram_set_id` 的调用路径。
4. 作为测试维护者，我希望有回归测试覆盖污染 `current_source`，以便防止后续改动重新信任模型复制源码。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 修复 `modify_diagram_source` 当前源码来源的明确需求与已确认事故根因。
- 系统输入: `diagram_set_id`、actor user id、`DiagramSet.Source`、可选 `current_source`。
- 依赖输入: `diagramset.Service.Get(userID, diagramID)`。

### 4.2 输出

- 工具契约输出: `current_source` 非必填；说明引导模型优先传 `diagram_set_id`。
- 代码输出: `modify_diagram_source` 执行时优先使用服务端持久化 source。
- 测试输出: 单元测试覆盖权威 source 优先与校验放宽。
- 文档输出: 任务文档与验证结果。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/agent/tools/drawtools`: Draw Agent 工具实现与单测。

### 5.2 涉及接口

- Agent tool schema: `modify_diagram_source` 的参数必填性与说明。
- 无 HTTP API 变更。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 只读取 `diagram_sets.source`，不新增或修改表结构。

### 5.5 涉及部署/运维

- 无部署脚本变更。

## 6. 约束条件

- 技术约束: 保持现有 `resolveCurrentIR()` 的防御性风格；读取失败不能中断工具调用。
- 时间约束: 本次聚焦最小可行修复。
- 兼容性约束: 没有 `diagram_set_id` 的旧调用仍需能通过 `current_source` 工作。
- 安全/权限约束: 读取 DiagramSet 必须继续使用 actor user id 与现有 `DiagramService.Get()` 可见性规则。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 服务端读取不到图时误中断工具 | 旧调用或异常上下文失败 | 中 | 查询失败静默回退到 `current_source` |
| 参数改非必填后无任何源码来源 | 工具后续处理空源码 | 低 | `Validate()` 要求 `diagram_set_id` 或 `current_source` 至少一个非空 |
| 使用他人不可见 diagram_set_id | 越权读取风险 | 低 | 继续通过 `DiagramService.Get(userID, id)` 走现有可见性 scope |
| 只修 drawio 分支遗漏其它引擎 | mermaid/plantuml 等仍受污染参数影响 | 中 | 在 `Execute()` 共用 `current` 变量处解析，所有引擎受益 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 服务端 source 优先 | 同时传 `diagram_set_id` 与污染 `current_source` 时，修改结果基于 DB `Source` | US-1, US-4 |
| AC-2 | 参数契约降噪 | `current_source` 为非必填，说明明确有 `diagram_set_id` 时无需重复贴源码 | US-2 |
| AC-3 | 校验兼容 | 仅传 `diagram_set_id` 且有 instruction/engine 时 Validate 通过；两者都空时报错 | US-2, US-3 |
| AC-4 | 失败回退 | `diagram_set_id` 缺失、解析失败、查询失败或 DB source 为空时回退 `current_source` | US-3 |
| AC-5 | 验证通过 | 相关包 `go test` 与 `go build ./...` 通过，或记录明确阻塞 | US-4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，用户已确认根因与范围。
- 是否存在阻塞: 无。
