# 需求分析

- Task ID: 202606300334-diagram-ir-drawio-phase1
- 任务级别: P（新增持久化字段，涉及 diagram_sets / diagram_set_versions）
- 分支: feat/studio-nodes

## 背景

ADR 0030 已接受「语义 IR + 确定性渲染」作为 AI 绘图可靠性方案。当前 drawio 让 LLM 直接输出 mxXML，容易出现截断、XML 转义错误、几何写成属性、坐标重叠等结构性问题。本任务只实施 Phase 1：drawio 改走 IR，不触碰 excalidraw 和其他 DSL 引擎的行为。

## 目标

1. 新增 `pkg/diagramir`，定义闭合的语义 IR、校验/归一化、DOT 构建、go-graphviz plain 布局解析、drawio mxXML 确定性渲染。
2. drawio 的 `generate_diagram_source` 改为「LLM 输出 IR JSON → 校验，失败时一次修复重试 → 布局 → render drawio」。
3. drawio 的 `modify_diagram_source` 优先编辑已有 IR；没有 IR 时按用户指令重新生成 IR，再布局和渲染。
4. drawio 的 IR 作为 canonical artifact 持久化；`source` 只作为派生渲染缓存。
5. 移除 drawio raw XML prompt 主路径，drawio 校验器只保留便宜防御性检查。
6. 不改变 SSE 协议、`translateLoopEvents` 事件翻译、前端代码，也不改变 mermaid/d2/graphviz/markmap/plantuml/excalidraw 当前路径。

## 非目标

- 不实现 Phase 2 excalidraw IR 渲染。
- 不实现 Phase 3 跨引擎 IR。
- 不实现 Phase 4 structured output / forced tool-use。
- 不做前端 hydrate、SSE vocabulary、部署脚本或生产配置变更。

## 用户故事

- 作为用户，我请求 drawio 图时，画布收到的仍是 drawio mxXML，但这个 XML 由后端确定性生成，能稳定解析和渲染。
- 作为用户，我修改已有 drawio 图时，若系统有该图 IR，则 AI 修改语义结构而不是手改 XML，重新布局后得到新的 mxXML。
- 作为维护者，我可以从数据库里取回 drawio IR，作为后续修改和版本化的 canonical source。

## 输入输出

- 输入：drawio engine、用户 intent/chart_type/context/style_hint 或 current_source/instruction，以及可选 current_ir/diagram_set_id。
- 输出：工具结果仍保持 `{engine, source}`，可额外携带 `ir`；SSE 对前端仍发 `source.delta` 和 `source.final`。
- 持久化输出：`diagram_sets.ir` 与 `diagram_set_versions.ir` 存 drawio IR JSON；非 drawio 可为空。

## 影响范围

- 新包：`pkg/diagramir`
- 生成/修改工具：`pkg/agent/tools/drawtools`
- DrawChat 校验：`pkg/api/drawchat/validate.go`
- 图集模型/DTO/服务/版本：`internal/models`、`pkg/api/diagramset`
- 迁移启动：`internal/bootstrap`、`cmd/server/main.go`
- 测试：`pkg/diagramir` 及 touched packages 的单测

## 约束

- go-graphviz 必须按现有 `pkg/diagramsets/thumbnail.go` 的 v0.2.10 API 使用。
- drawio renderer 必须集中 XML 转义，节点几何必须是 `<mxGeometry ... as="geometry"/>` 子元素，不允许 geometry 属性。
- IR 不含坐标，坐标只来自 Graphviz plain 布局。
- 修复重试只做一次，且把校验错误反馈给 LLM。
- 不推送、不合并、不部署、不改前端。

## 风险

- go-graphviz `Format` 没有内置 Plain 常量，需要使用 `graphviz.Format("plain")`；解析 plain 时要处理 edge label 可选字段。
- 数据库字段新增为 P 级变更；需要幂等迁移，避免 AutoMigrate 与手写迁移冲突。
- 现有 save tool 原来只接受 source；若不扩展 `ir` 参数，生成出的 IR 无法随「保存到 Bucket」持久化。
- modify path 从现有 mxXML 无法可靠反推 IR；无 IR 时只能重新生成 IR，这是 ADR 0030 已接受的 Phase 1 限制。

## 验收

- `go test ./pkg/diagramir/...` 通过。
- 所有 touched packages 单测通过。
- `go build ./...` 通过。
- diagramir golden 测试验证 XML 可解析、每个节点有非零几何子元素、没有 `geometry="` 属性、特殊字符被转义、坏 edge 引用会报错。
- drawtools 测试覆盖 drawio IR 校验失败后的单次修复重试。
