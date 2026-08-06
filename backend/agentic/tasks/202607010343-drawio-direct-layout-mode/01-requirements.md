# 01 需求分析

## 背景

产品决策已经明确：drawio 的默认生成/修改路径从「Semantic IR + Graphviz 自动布局」改为「LLM 直接产出带坐标的 drawio mxXML」。IR+Graphviz 管线保留，但降级为运行时配置中的可选兜底，默认关闭。核心动机是恢复 drawio 原生自由摆放、嵌套容器、UML 分区等能力，并修复局部修改被 Graphviz 全量重排导致坐标漂移的问题。

## 任务级别

本任务按 P 级处理。原因：新增 `/api/v1/agent/config/diagram` 公共配置接口，并改变 drawio 默认生成/修改路径。未涉及数据库 schema 变更，`diagram_sets.ir` 保留给可选 `ir_graphviz` 模式。

## 目标

- 新增 `Diagram` 运行时配置域，支持 `drawio_layout_mode = direct | ir_graphviz`，默认 `direct`。
- `generate_diagram_source` 在 drawio + direct 模式下直接生成合法 mxXML，并带一次校验失败修复重试。
- `modify_diagram_source` 在 drawio + direct 模式下优先支持 `cell_patches` 确定性直改，纯样式/文字修改不经过 LLM 全量重写。
- `modify_diagram_source` 在 drawio + direct 模式下，无 `cell_patches` 时走 LLM 全量重写，并带 mxXML 校验与一次修复重试。
- 保留旧 IR+Graphviz 代码路径，仅在 `drawio_layout_mode = ir_graphviz` 时触发。
- frontend-v2 的 TACK 模型配置页增加 drawio 生成引擎开关，并接入后端新接口。
- 补充单测与验证，重点证明 `cell_patches` 修改指定节点时，其它节点坐标/内容逐字节不变。

## 非目标

- 不删除 `diagramir`、`DiagramSet.IR` 或旧 IR+Graphviz 渲染代码。
- 不改旧前端 `code-scalpel`。
- 不为 mermaid / d2 / plantuml / graphviz / markmap / excalidraw 增加新的校验机制。
- 不改变 drawio 画布前端渲染协议之外的行为。

## 用户故事

- 作为使用 drawio 的用户，我新建 drawio 图时，应得到带明确坐标的 mxXML，而不是被 Graphviz 约束的拓扑布局。
- 作为编辑已有 drawio 图的用户，我框选 3 个节点改颜色时，只应改这 3 个节点的 style，其它节点坐标、标签和 XML 字节不应漂移。
- 作为需要快速自动排版的用户，我可以在 TACK 里主动切回 IR+Graphviz，让 drawio 使用旧自动布局兜底。
- 作为运维/产品配置者，我可以通过 GET/PUT agent config 查看和切换 drawio 布局模式。

## 输入输出

- 输入：`generate_diagram_source(engine=drawio, intent, chart_type?, context?, style_hint?)`。
- 输出：direct 模式返回 `{engine, source}`，source 为完整 mxXML；`ir_graphviz` 模式继续返回 `{engine, source, ir}`。
- 输入：`modify_diagram_source(engine=drawio, current_source, instruction, cell_patches?, current_ir?, diagram_set_id?)`。
- 输出：direct + `cell_patches` 返回确定性 patch 后的完整 mxXML；direct + 全量重写返回校验通过的完整 mxXML；`ir_graphviz` 模式维持旧返回。
- 输入：`PUT /api/v1/agent/config/diagram`，body 形如 `{"drawio_layout_mode":"direct"}`。
- 输出：`GET /api/v1/agent/config` payload 增加 `diagram.drawio_layout_mode`。

## 影响范围

- 后端：`pkg/runtimeconfig`、`pkg/api/agent`、`pkg/api/agent_runtime_builder.go`、`pkg/agent/tools/drawtools`。
- 前端 v2：`lib/agentConfig.ts`、`components/tack/ModelsView.tsx`、`messages/en.json`、`messages/zh.json`。
- 测试：runtime config、agent config handler、drawtools drawio direct XML 校验/生成/修改。

## 约束

- 必须先落文档再改代码。
- 新增文档使用新加坡中文。
- `direct` 是默认值，空配置或旧数据库配置必须自动合并为 `direct`。
- `cell_patches` 不存在 cell id 时必须报错，交由 LLM 决定重试或改用全量重写。
- `cell_patches` 只合并提到的 style key、可替换 `value`；其它 style key 与其它 cell 必须保留。
- 校验失败只自动修复一次，避免无限 LLM 循环。

## 风险与验收

主要风险是 LLM 直接生成 mxXML 的可靠性不足、XML 校验过松导致坏图落盘、校验过严导致合理图被拒、配置切换破坏旧 IR 管线、前端配置 UI 与后端 payload 不一致。

验收标准：

- 后端配置默认值为 `direct`，可 PUT 切到 `ir_graphviz` 并持久化。
- drawio direct 生成路径调用 mxXML prompt 和校验修复，不调用 IR+Graphviz。
- drawio direct 修改路径支持 `cell_patches`，并有测试证明非目标节点的 XML 片段逐字节不变。
- drawio `ir_graphviz` 模式仍触发旧 IR+Graphviz 流程。
- frontend-v2 TACK 页面可显示并切换 drawio 生成引擎。
- `go build ./...`、`go test ./...`、`npx tsc --noEmit`、`npx vitest run` 按要求执行并记录结果。

