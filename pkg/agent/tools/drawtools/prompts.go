// Package drawtools holds Tool implementations specific to the DrawAgent skill:
// retrieve_diagram_template, borrow_diagram_style, explain_diagram,
// generate_diagram_source, modify_diagram_source, plus the @ context resolver.
//
// Other tools the DrawAgent uses (search_entities, get_callers, etc.) live in
// the parent pkg/agent/tools package and are pulled in via the skill's
// allowed_tools whitelist.
package drawtools

import "strings"

// SupportedEngines is the canonical engine vocabulary; mirrors the frontend
// RegisteredEngineId set. Used for arg validation.
var SupportedEngines = []string{
	"mermaid", "plantuml", "graphviz", "d2", "excalidraw", "drawio",
}

// IsSupportedEngine returns whether name is one of the six supported engines.
func IsSupportedEngine(name string) bool {
	n := strings.ToLower(strings.TrimSpace(name))
	for _, e := range SupportedEngines {
		if e == n {
			return true
		}
	}
	return false
}

// PromptCommon is prepended to every generator call; it sets the protocol
// expectations independent of engine.
const PromptCommon = `你是 code-scalpel 项目里的 DrawAgent 源码生成器。

约束：
- 输出必须是目标引擎可直接渲染的 DSL；不要 markdown fence，不要解释文字
- 不要插入 "// ..." 类自我说明注释，除非该语言原生支持注释
- 短小完整优先，超长图请拆分子图
- 如果输入信息不足（没有节点列表 / 不知道字段），用合理占位（'TODO' 等）而非凭空捏造
`

// EngineCheatsheet returns a per-engine syntax + style cheatsheet appended to
// the system prompt. Each is intentionally short — the goal is "enough to
// disambiguate", not "complete language reference."
func EngineCheatsheet(engine string) string {
	switch strings.ToLower(strings.TrimSpace(engine)) {
	case "mermaid":
		return cheatMermaid
	case "plantuml":
		return cheatPlantuml
	case "graphviz":
		return cheatGraphviz
	case "d2":
		return cheatD2
	case "excalidraw":
		return cheatExcalidraw
	case "drawio":
		return cheatDrawio
	default:
		return ""
	}
}

const cheatMermaid = `
## Mermaid 速查
首行决定图类型：
- flowchart TD / LR / BT / RL  方向控制
- sequenceDiagram             时序
- classDiagram                类图
- stateDiagram-v2             状态机
- erDiagram                   ER 图
- gantt / pie / journey / mindmap / timeline / quadrantChart
节点形状：[方框] (圆角) {菱形} ((圆)) [[子流程]] [(数据库)]
连线：--> -->|文本| -.-> ==>
classDef 给同类节点统一样式
`

const cheatPlantuml = `
## PlantUML 速查
首行 @startXXX 决定类型，结尾 @endXXX：
- @startuml ... @enduml      （泛 UML，按内容自适应：含 actor / participant ⇒ 时序）
- @startactivity / @startclass / @startobject / @startcomponent /
  @startusecase / @startstate / @startmindmap / @startwbs / @startgantt
常用：
- skinparam monochrome true   单色风
- !theme <name>               主题
- participant / actor / boundary / control / entity / database  时序角色
- |泳道| start / stop / :步骤; / if then else  活动图
`

const cheatGraphviz = `
## Graphviz DOT 速查
- digraph G { rankdir=LR; node [shape=box, style=rounded]; ... }
- 形状：box / ellipse / diamond / cylinder / folder / record
- 边：A -> B [label="..."]; A -> B [style=dashed, color=red];
- 分组：subgraph cluster_x { label="..."; A; B; }
- 默认 LR 横向，TB 纵向
`

const cheatD2 = `
## D2 速查
基础：a -> b -> c
带标签：a -> b: 触发
形状：a: { shape: cylinder }
样式：a.style.fill: "#fee"  /  a.style.stroke-dash: 3
分组：group: { a; b; a -> b }
不需要顶层 declaration；语法非常轻量
`

const cheatExcalidraw = `
## Excalidraw 速查（骨架格式 —— 前端用 convertToExcalidrawElements 转成完整元素）
顶层固定：{"type":"excalidraw","elements":[...]}
每个元素只写语义字段，不要写 seed / version / versionNonce / angle（前端自动补全）。

形状（文字必须放在 label.text，不要把 text 直接写在形状上）：
{"type":"rectangle","id":"n1","x":100,"y":40,"width":160,"height":60,"label":{"text":"步骤"},"backgroundColor":"#b2f2bb"}
type 可选：rectangle / ellipse / diamond；每个形状必须有唯一 id。

纯文本：{"type":"text","x":100,"y":40,"text":"标题"}

箭头（用 start.id / end.id 引用形状的 id，不要用 startBinding）：
{"type":"arrow","x":180,"y":110,"width":0,"height":60,"start":{"id":"n1"},"end":{"id":"n2"},"label":{"text":"是"}}

位置 x,y 与尺寸 width,height 必填。
`

const cheatDrawio = `
## Draw.io (drawio) XML 速查
最小：
<mxfile><diagram id="d1" name="Page-1">
  <mxGraphModel dx="800" dy="600" grid="1" gridSize="10">
    <root>
      <mxCell id="0"/>
      <mxCell id="1" parent="0"/>
      <mxCell id="2" parent="1" vertex="1" value="A" style="rounded=1;..."><mxGeometry x="0" y="0" width="80" height="40" as="geometry"/></mxCell>
    </root>
  </mxGraphModel>
</diagram></mxfile>
style 关键键：shape / rounded / fillColor / strokeColor / fontColor / endArrow
`
