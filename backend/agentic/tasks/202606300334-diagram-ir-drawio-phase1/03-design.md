# 方案设计

- Task ID: 202606300334-diagram-ir-drawio-phase1

## 候选方案

| 方案 | 内容 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 继续 raw mxXML + 更强 validator | 改动小 | 不能消除截断、转义、坐标和 XML 结构问题 | 放弃 |
| B | LLM 产 IR，后端确定性布局和渲染 drawio | 符合 ADR，F2/F3/F4 by construction | 需要新增包、迁移和测试 | 采用 |
| C | 本阶段只做生成，不做 IR 持久化 | 改动更小 | modify 无法稳定编辑已有图，违背 Phase 1 persistence | 不采用，除非迁移阻塞 |

## 最终方案

### 1. `pkg/diagramir`

- `IR` / `Node` / `Edge` / `Group` / `Style` 类型贴合 ADR 0030 schema。
- `ParseAndValidateIR([]byte) (*IR, error)`：
  - JSON decode 严格要求 object。
  - `type` / `direction` 做默认与闭合枚举归一化。
  - node id/group id sanitize；空 id 自动分配稳定 id。
  - unknown shape → `process`，unknown kind → `arrow`，unknown dir → `forward`。
  - edge.from/to 与 group.members 必须解析到节点 id，否则返回含字段路径的错误。
  - label 不在 parse 阶段 XML 转义，统一留到 renderer。
- `BuildDOT(ir *IR) string`：
  - 输出 digraph，`rankdir` 来自 direction。
  - 节点带固定 font、fontsize、shape、width/height hints。
  - group 输出 `subgraph cluster_*`。
- `Layout(ctx, ir)`：
  - DOT → `graphviz.ParseBytes` → `g.SetLayout(...)` → `Render(..., graphviz.Format("plain"))`。
  - `mindmap` 用 `TWOPI`，其他 boxes-and-arrows 先用 `DOT`。
  - plain parser 读取 node 和 edge spline，inch × 72，转为 drawio 左上角坐标和宽高。
  - `LayoutResult{Nodes map[string]Rect; Edges map[string][]Point}`，edge key 用稳定 `from->to#index`。
- `RenderDrawio(ir *IR, lay LayoutResult) (string, error)`：
  - 输出完整 `<mxfile><diagram><mxGraphModel><root>`。
  - base cells 固定 `id="0"`、`id="1" parent="0"`。
  - 节点 `mxCell vertex="1"`，几何永远是 `<mxGeometry ... as="geometry"/>` 子元素。
  - 边 `mxCell edge="1"`，source/target 指向节点 mxCell id，waypoints 放 `<Array as="points">`。
  - 一个 `xmlEscapeAttr` 负责所有属性值转义。

### 2. drawtools drawio 分流

- `GenerateSourceTool.Execute`：
  - 非 drawio 保持当前路径。
  - drawio 使用新 IR system prompt，要求只输出 JSON object。
  - 调 `ParseAndValidateIR`；失败时带错误做一次 repair retry。
  - 成功后 layout + render，返回 `{engine, source, ir}`。
- `ModifySourceTool.Execute`：
  - 参数增加可选 `current_ir`。
  - drawio 若有 current_ir：提示 LLM 基于当前 IR JSON 和 instruction 编辑 IR。
  - 若没有 current_ir：把 instruction/current_source 当上下文重新生成 IR。
  - 同样一次 repair retry，layout + render，返回 `{engine, source, ir}`。
- 新增小型 helper，复用 prompt、repair、render 流程，避免 generate/modify 重复。

### 3. 持久化

- `models.DiagramSet` 新增 `IR string gorm:"type:jsonb"`。
- `models.DiagramSetVersion` 新增 `IR *string gorm:"type:jsonb"`。
- DTO/request/response 增加可选 `ir`：
  - create/update/version/save 可传入 IR。
  - response 暴露 IR，便于后续工具调用或前端保存时带回。
- `diagramset.Service`：
  - Create/CreateAIGenerated 写入 IR。
  - Update 支持更新 IR；source 更新时不自动清空 IR，调用方负责传正确缓存。
  - CreateVersion 写版本 IR，并同步主表 IR。
  - Fork 复制发布版本 IR 或源图 IR。
- 迁移：
  - 新增 `internal/bootstrap.MigrateDiagramIR`，`ALTER TABLE ... ADD COLUMN IF NOT EXISTS ir jsonb`。
  - 在 `cmd/server/main.go` AutoMigrate 后调用，和现有 diagram_set 扩列风格一致。

### 4. retire band-aids

- `EngineCheatsheet("drawio")` 不再返回 `cheatDrawio`，避免 active prompt 继续要求 raw mxXML。
- `validateDrawio` 保留 `<mxfile>`、`geometry_as_attr`、`missing_geometry` 三个 cheap defense-in-depth；不新增 XML 解析作为主防线。

## 实施切片

1. 新增 `pkg/diagramir` 类型、校验、DOT、layout、renderer 和单测。
2. 接入 drawtools drawio generate/modify 分流，并加 repair-path 测试。
3. 扩展 diagramset 模型/DTO/服务/save tool/迁移。
4. 调整 drawio cheatsheet 和 validator 测试。
5. gofmt/goimports，跑 package tests 和 `go build ./...`。

## 接口/数据结构变更

- 工具结果新增可选 `ir` 字段；`engine/source` 不变。
- `save_diagram` 参数新增可选 `ir`。
- DiagramSet API request/response 新增可选 `ir`。
- DiagramSetVersion request/response 新增可选 `ir`。

## 兼容性

- 旧客户端不传 IR 仍可 create/update 非 drawio 图。
- 旧 drawio 数据 IR 为空时，modify 会重新生成 IR。
- SSE 和前端 canvas source 注入不变。

## 回滚方案

1. 代码回滚到 raw drawio path 后，新增 `ir` 字段可保留为空，不影响旧代码读取 `source`。
2. 若需要数据库回滚，可执行 `ALTER TABLE diagram_set_versions DROP COLUMN ir; ALTER TABLE diagram_sets DROP COLUMN ir;`，但默认不建议删除以免丢失 drawio canonical artifact。

## 灰度/发布建议

- 本地和测试环境先跑 drawio 生成/修改冒烟。
- 生产启用时关注 drawio 工具失败率、IR validation error、graphviz layout error。
- 如发现异常，可临时切回非 drawio raw path 的旧 commit；不需要前端回滚。

## 验证方案

- `go test ./pkg/diagramir/...`
- `go test ./pkg/agent/tools/drawtools ./pkg/api/drawchat ./pkg/api/diagramset`
- `go build ./...`
- 代码核对：`translateLoopEvents` 和 SSE vocabulary 未改。
