# 交付总结

- Task ID: 202606300334-diagram-ir-drawio-phase1
- 状态: 已闭环（未提交、未推送、未部署）

本次完成 ADR 0030 Phase 1 的后端主体：drawio 不再让 LLM 直接手写 mxXML，而是让 LLM 产无坐标 Semantic IR JSON；后端用 go-graphviz plain 布局并由 `pkg/diagramir.RenderDrawio` 确定性输出完整 mxXML。renderer 集中 XML attribute escaping，节点几何只会生成 `<mxGeometry ... as="geometry"/>` 子元素，坐标来自 Graphviz，不来自 LLM。

## 需求分析摘要

drawio 原 raw XML 生成路径会结构性触发截断、转义错误、几何属性写法和坐标重叠。Phase 1 的需求是只替换 drawio：IR 作为 canonical artifact，source 作为派生 render cache；其他引擎路径、SSE、前端保持不变。

## 现状分析摘要

现有 `generate_diagram_source` / `modify_diagram_source` 对所有引擎共用 direct DSL prompt；drawio prompt 与 DB engine skill 都是 raw mxXML how-to。`diagram_sets.source` 和 `diagram_set_versions.template_body` 存 source，Studio node 只引用 diagram set。

## 设计方案摘要

采用 `IR → DOT → go-graphviz plain → LayoutResult → deterministic drawio renderer`。drawtools 对 drawio 分流到 IR prompt + 单次 repair retry；非 drawio 保持原路径。持久化新增 nullable JSONB `ir`，旧图与非 IR 引擎不受影响。

## 实施内容

- 新增 `pkg/diagramir`：IR types、JSON schema prompt、校验/归一化、DOT builder、Graphviz plain layout parser、drawio renderer、单测。
- drawio generate/modify 改走 IR；tool result 保持 `engine/source` 并额外带 `ir`。
- `modify_diagram_source` 支持 `current_ir` / `diagram_set_id`，可从存储图读取 IR；没有 IR 时重新生成 IR。
- `save_diagram`、DiagramSet API、版本 API、publish/fork/backfill 路径支持 IR。
- 新增 `MigrateDiagramIR`，为 `diagram_sets` 和 `diagram_set_versions` 添加 `ir jsonb`。
- drawio active cheatsheet 和 seeded engine skill 改为 IR 管线纪律；raw XML checks 只保留为防御性断言。

## 验证结果

- `go test ./pkg/diagramir/... ./pkg/agent/tools/drawtools ./pkg/api/drawchat ./pkg/api/diagramset ./internal/bootstrap` 通过。
- `go build ./...` 通过。

## 闭环结论

Phase 1 后端闭环已完成。未完成项：没有做真实前端画布症状级验证，因为本任务明确禁止部署且要求前端不变；后续可在允许本地前端联调时用真实 drawio 生成请求确认画布可见、可选、可注释。
