# 02 现状分析

## 文档信息

- Task ID: 202607010446-modify-diagram-source-authoritative-source
- 需求标题: modify_diagram_source 的 current_source 改为服务端权威读取
- 日期: 2026-07-01
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/agent/tools/drawtools/modify_source.go`
- 关键服务: `pkg/api/diagramset.Service.Get`
- 关键测试: `pkg/agent/tools/drawtools/drawio_xml_test.go`、`drawio_ir_test.go`
- 配置位置: 无直接配置；drawio 分支受 runtimeconfig 的 layout mode 影响。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/agent/tools/drawtools/modify_source.go` | `modify_diagram_source` 参数、校验、执行与 `resolveCurrentIR` | 是 |
| `pkg/agent/tools/drawtools/drawio_xml_test.go` | drawio XML direct/cell_patches 单测 | 是 |
| `pkg/agent/tools/drawtools/drawio_ir_test.go` | drawio IR 路径与测试 helper | 可能复用 helper，不一定改 |
| `pkg/agent/tools/drawtools/generate_source.go` | 生成工具，无当前源码复制参数 | 否 |
| `pkg/api/diagramset/service.go` | `Get(userID, id)` 权限过滤读取 DiagramSet | 否 |
| `internal/models/diagram_set.go` | `DiagramSet.Source` 字段定义 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
LLM tool-call args
  -> ModifySourceTool.Validate(args)
  -> ModifySourceTool.Execute(ctx, args)
  -> current := stringArg(args, "current_source")
  -> drawio cell_patches / drawio IR / drawio XML direct / common DSL modify
  -> 返回修改后的完整 source
```

### 2.2 关键调用说明

- `Parameters()` 当前把 `current_source` 标为 `Required: true`，描述为“当前 Monaco 编辑器中的完整源码”。
- `Validate()` 当前在 `current_source == ""` 时直接报错。
- `Execute()` 当前直接把 `current_source` 存入共用变量 `current`，所有分支都使用它。
- `resolveCurrentIR()` 已有类似权威读取逻辑：模型未传 `current_ir` 时，使用 `diagram_set_id`、actor user id 和 `DiagramService.Get()` 读取持久化 `IR`，任何失败都返回空串。

## 3. 当前实现机制

### 3.1 功能行为

- drawio direct 模式若传 `cell_patches`，会对 `current` 应用确定性 XML cell patch。
- drawio IR Graphviz 模式会用 `currentIR` 与 `current` 调 LLM 编辑 IR，再渲染 XML。
- 其它引擎会把 `current` 拼入 LLM prompt，请模型输出完整新源码。

### 3.2 关键逻辑

- `current_source` 是 LLM 生成的 tool-call 参数，不会与 DB `DiagramSet.Source` 比对。
- `diagram_set_id` 当前只给 `resolveCurrentIR()` 使用，且描述为 drawio 专用读取 IR。

### 3.3 已有保护/约束

- drawio XML 有结构校验，会拒绝重复 id、缺失 target、缺失 geometry 等异常。
- `DiagramService.Get()` 走 `Visible(userID)` scope，可防止读取不可见 diagram set。
- `resolveCurrentIR()` 对 nil service、空 ID、UUID parse error、无 actor、查询错误、nil IR 都静默失败。

## 4. 已知问题

- 当前源码权威来源错误：服务端已持久化 source 存在，却要求模型复制大文档并直接信任模型参数。
- 参数契约加剧风险：`current_source` 必填导致模型即使有 `diagram_set_id` 也要重复传大 XML。
- 校验层发现污染后无法识别污染来自模型参数，容易引发错误恢复路径。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Drawtools 的修改工具。
- DiagramSet service 的读取能力。

### 5.2 相关接口

- Agent tool 参数 schema，不涉及外部 HTTP API。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `diagram_sets.source` 为 `text not null`，可作为当前图源码的服务端权威值。

## 6. 上下游影响

### 6.1 上游依赖

- Agent loop 需要在 context 中注入 actor user id；现有 `resolveCurrentIR()` 已依赖同一机制。
- LLM 应优先提供 `diagram_set_id`；没有 ID 时继续提供 `current_source`。

### 6.2 下游影响

- drawio cell_patches、drawio XML direct、drawio IR 和通用 DSL 修改都将基于同一解析后的 `current`。
- 工具返回结构不变，前端消费不受影响。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: `current_source` 没有复用 `diagram_set_id` + `DiagramService.Get()` 的权威读取模式。
- 后续设计重点: 新增防御性 `resolveCurrentSource()`，统一接入 `Execute()` 共用 current，并调整参数 schema 与 Validate。
