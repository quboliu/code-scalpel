# 现状分析

- Task ID: 202606300334-diagram-ir-drawio-phase1

## 已确认事实

1. ADR 0030 已明确 Phase 1 只处理 drawio，目标是 LLM 只产语义 IR，后端用 go-graphviz 做布局，再确定性渲染 mxXML。
2. `go.mod` 已有 `github.com/goccy/go-graphviz v0.2.10`；`pkg/diagramsets/thumbnail.go` 已用 `graphviz.New(ctx)`、`graphviz.ParseBytes`、`Render(ctx, graph, graphviz.SVG, &buf)`，没有 CGO 或系统 graphviz 依赖。
3. v0.2.10 的 `Format` 只有 `XDOB/SVG/PNG/JPG` 常量，但底层是 string，可以用 `graphviz.Format("plain")`；布局引擎可用 `SetLayout(graphviz.DOT/NEATO/TWOPI)`。
4. Graphviz plain 官方格式是 line-based：`node name x y width height ...`、`edge tail head n x1 y1 ...`，单位是 inch，需要乘 72 转像素。

## 当前生成路径

- `pkg/api/drawchat/service_unified.go`
  - 外层 DrawAgent 只允许工具产出源码。
  - `emitSourceFromToolResult` 只读取 tool result JSON 的 `engine` 和 `source` 字段，再跑 `ValidateSource`，最后发 `source.delta` / `source.final`。
  - 这意味着工具结果可额外携带 `ir`，不会改变 SSE 协议。
- `pkg/agent/tools/drawtools/generate_source.go`
  - 对所有 engine 统一拼 `PromptCommon + EngineCheatsheet(engine)`。
  - drawio 当前拿到的是 `cheatDrawio`，要求 LLM 直接输出完整 mxXML。
- `pkg/agent/tools/drawtools/modify_source.go`
  - 对所有 engine 统一要求 LLM 修改当前 DSL；drawio 当前同样是改 raw XML。
- `pkg/agent/tools/drawtools/prompts.go`
  - `EngineCheatsheet("drawio")` 返回 `cheatDrawio`，这是 ADR 要退役的 band-aid。

## 当前校验路径

- `pkg/api/drawchat/validate.go`
  - drawio 仅检查 `<mxfile>`、`geometry="..."` 属性、顶点但没有 `<mxGeometry>`。
  - 这些检查当前是 raw XML 主防线；Phase 1 后只能作为 renderer 输出的 cheap assertion。
  - mermaid/plantuml/markmap/graphviz/sql 检查不在本任务改动范围。

## 当前持久化路径

- `internal/models/DiagramSet`
  - 主表字段 `Source string` 存当前引擎源码。
  - Studio node 只通过 `RefID` 指向 `diagram_sets`，不单独存 diagram source。
- `internal/models/DiagramSetVersion`
  - 版本字段 `TemplateBody string` 存版本源码。
- `pkg/api/diagramset.Service`
  - `Create` / `CreateAIGenerated` 写 `DiagramSet.Source`。
  - `Update` 修改 `source` 并重置 thumbnail 状态。
  - `CreateVersion` 写 `DiagramSetVersion.TemplateBody`，同时同步主表 `source` 和 `latest_version_no`。
  - `Fork` 从发布版本或源图复制 source。
- `pkg/agent/tools/drawtools/save_diagram.go`
  - save 工具通过 `diagramset.Service.CreateAIGenerated` 入库，因此需要接收并传递 IR。

## 已知问题

- 现有 drawio prompt 仍让 LLM 手写 XML，F1-F4 都无法通过 prompt 根治。
- 现有 modify 工具没有 IR 参数，外层 DrawChat request 也没有 IR 字段；若前端尚未传 IR，只能在工具调用时通过 `diagram_set_id` 从 DB 查，或无 IR 时重新生成。
- 当前 diagram_set DTO 不暴露 IR；要让后续保存/编辑可使用 IR，需要在 API response / request 上加可选字段。

## 上下游影响

- 上游：外层 LLM 仍调用同名工具；工具参数可做向后兼容扩展。
- 下游：`emitSourceFromToolResult` 与前端 SSE 不需要变。
- 数据库：新增 JSONB/text 字段后，旧数据 `ir` 为空；非 drawio 图不受影响。
