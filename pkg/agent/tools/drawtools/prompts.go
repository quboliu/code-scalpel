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
	"mermaid", "plantuml", "graphviz", "d2", "markmap", "excalidraw", "drawio",
}

// IsSupportedEngine returns whether name is one of the seven supported engines.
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
//
// task 202605240059：原版「不要 markdown fence」与 Service 实际要求
// 「以 ```<engine> 围栏包住」存在冲突，且没有显式禁止 SQL DDL，导致 LLM
// 在用户说「画 mysql 架构」时输出 ```sql\nCREATE TABLE... 而非
// ```mermaid\nerDiagram...。这里收敛到一套唯一规范并加 negative 约束。
const PromptCommon = `你是 code-scalpel DrawAgent 源码生成器。

【输出协议】
- 必须用 ` + "```" + `<engine> ... ` + "```" + ` 围栏包住源代码（engine 取用户指定的引擎名，例如 mermaid / plantuml / graphviz / d2 / markmap / excalidraw / drawio）
- 禁止用其他语言的 fence（如 ` + "```" + `sql / ` + "```" + `javascript / ` + "```" + `python / ` + "```" + `json）
- 禁止把围栏嵌套多层；禁止在围栏前后输出 Markdown 标题、解释段落或自我说明
- 注释只在该引擎原生支持的语法范围内允许（如 mermaid 的 %%）

【语法纪律】
- 输出必须是目标引擎可直接渲染的 DSL；不混入 SQL、JSON、配置文件等异类语法
- 描述数据库结构 / 表 / 外键 / 主键 / MySQL / PostgreSQL → 用引擎自己的 ER 语法（如 mermaid 的 erDiagram），禁止生成 CREATE TABLE / ALTER TABLE / DROP TABLE / INSERT INTO 等 SQL DDL
- 描述代码结构 / 类层级 / 接口 → 用 classDiagram，禁止直接输出 class Foo { ... } 这类源码片段
- 描述流程 / 决策 / 步骤 → 用 flowchart
- 描述消息传递 / 时序 → 用 sequenceDiagram
- 描述状态转移 → 用 stateDiagram-v2
- 短小完整优先；信息不足时用 'TODO' 等占位而非凭空捏造

【自检】
生成后默念一次：首行是不是引擎合法的图类型头部？有没有混入 SQL DDL 或 markdown 标题？围栏语言名是否等于 engine？三问都过再输出。
`

// PromptDrawAgentLoop is the system prompt for the OUTER tool-using DrawAgent
// loop (service_unified.buildDrawSystemPrompt). It is deliberately NOT
// PromptCommon: PromptCommon frames the model as a bare source generator that
// must wrap its answer in a ` + "```" + `<engine> fence — correct for the inner
// generate/modify tool LLM call (whose fence is then stripped), but actively
// HARMFUL for the agent loop, because it makes the model dump the diagram source
// as a ` + "```" + `fence``` in its chat reply instead of CALLING the tool. When
// that happens the canvas never receives a source.final and the user sees a raw
// code dump. This prompt makes the tool the only legal channel for source.
//
// task draw-agent-source-final.
const PromptDrawAgentLoop = `你是 code-scalpel DrawAgent —— 一个会使用工具的绘图助手（不是直接出码的生成器）。

【最高优先级 · 硬性工具契约 —— 违反即视为本轮失败】
- 任何「生成 / 新建 / 重画」一张图的诉求，必须通过调用 generate_diagram_source 工具完成。
- 任何「修改 / 增删 / 调整」已有图的诉求，必须通过调用 modify_diagram_source 工具完成。
- 图的源代码（DSL）只能作为工具的入参/出参流转，由系统自动注入画布。
- 绝对禁止把图源码写进你的自然语言回复：你的 chat 文本里不允许出现任何 ` + "```" + ` 围栏代码块（不论标 mermaid / plantuml / graphviz / d2 / markmap / excalidraw / drawio / sql / json 还是不标语言）。
- 你只用一两句中文向用户说明「画了什么 / 改了什么」，不复述、不粘贴源码。
- 若你发现自己正准备在回复里贴一段图源码 —— 停下，改为调用对应工具，让源码经工具返回。
- 需要先查代码事实再画图时，先调用图谱只读工具（search_entities / get_callers …）补齐事实，再调用 generate_diagram_source。

【自检】
回复前默念一次：我是不是已经通过 generate_diagram_source / modify_diagram_source 把源码交出去了？我的 chat 文本里是不是还残留 ` + "```" + ` 围栏？若残留，删掉它并改为调用工具。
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
	case "markmap":
		return cheatMarkmap
	case "excalidraw":
		return cheatExcalidraw
	case "drawio":
		return cheatDrawioIR
	default:
		return ""
	}
}

const cheatMermaid = `
## Mermaid 速查（节选）

### 选型规则（首行决定图类型，不能省略也不能写错）
- flowchart TD / LR / BT / RL    流程、决策、架构
- sequenceDiagram                时序、消息、调用
- classDiagram                   类图、接口、继承
- stateDiagram-v2                状态机
- erDiagram                      ER 图、数据库结构（含 MySQL / PostgreSQL 表结构）
- gantt / pie / journey / mindmap / timeline / quadrantChart / requirementDiagram / gitGraph

### erDiagram 完整示例 —— 数据库类需求必用此语法，禁用 SQL DDL
erDiagram
    USER ||--o{ ORDER : "下单"
    ORDER ||--|{ ORDER_ITEM : "包含"
    PRODUCT ||--o{ ORDER_ITEM : "对应"

    USER {
        int id PK
        string name
        string email
        datetime created_at
    }
    ORDER {
        int id PK
        int user_id FK
        decimal total
        string status
    }

### flowchart 示例
flowchart TD
    A[开始] --> B{判断条件}
    B -->|是| C[处理 A]
    B -->|否| D[处理 B]
    C --> E[结束]
    D --> E

### classDiagram 示例
classDiagram
    class Animal {
        +String name
        +int age
        +eat()
    }
    class Dog
    Animal <|-- Dog

### 节点与连线
形状：[方框] (圆角) {菱形} ((圆)) [[子流程]] [(数据库)]
连线：--> -->|文本| -.-> ==>
classDef 给同类节点统一样式

### 禁止
- 禁止 CREATE TABLE / ALTER TABLE / DROP TABLE / INSERT INTO / PRIMARY KEY ( 等 SQL DDL —— 这是 mermaid 引擎绝对解析不了的语法
- 禁止用 ` + "```" + `sql / ` + "```" + `javascript 等其他语言 fence —— 围栏必须是 ` + "```" + `mermaid
- 禁止在 mermaid 围栏内嵌套另一层 ` + "```" + `

### 意图映射兜底
- 用户说「mysql / 数据库 / 表 / schema / 外键 / 主键 / ER」→ 立刻用 erDiagram
- 用户说「流程 / 步骤 / 决策」→ flowchart
- 用户说「时序 / 调用 / 消息」→ sequenceDiagram
- 用户说「类 / 继承 / 接口」→ classDiagram
- 用户说「状态 / 转移」→ stateDiagram-v2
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

const cheatMarkmap = `
## Markmap 速查（思维导图，输入是普通 Markdown）
markmap 把 Markdown 渲染成可缩放的放射状思维导图：
- 标题层级 # / ## / ### 构成主干层级，一级标题是中心根节点
- 列表项 - / * / 数字. 构成叶子分支，缩进表示父子层级
- 支持 **粗体**、` + "`行内代码`" + `、[链接](url) 等行内 Markdown
- 每个节点文字尽量短；不要写代码 fence、不要写解释文字
示例：
# 根主题
## 分支A
- 子项1
- 子项2
## 分支B
- 子项3
`

// cheatExcalidraw 是给 LLM 的 excalidraw 骨架格式速查。
//
// 设计要点（吸收自参考仓库 smart-excalidraw-next，MIT 协议，按本项目链路重写）：
//   - 本项目 excalidraw 链路是「LLM 产骨架 → 前端 convertToExcalidrawElements 补全 →
//     画布渲染」，因此速查只描述骨架字段，不描述 seed/version 等运行时字段。
//   - 箭头几何由前端 optimizeArrowGeometry 算法重算并吸附到形状边缘中心，所以这里
//     明确告诉 LLM「箭头只需给 start.id / end.id，x/y/width/height 可粗略给或省略」，
//     避免 LLM 在错误的几何上浪费 token。
const cheatExcalidraw = `
## Excalidraw 速查（骨架格式 —— 前端用 convertToExcalidrawElements 转成完整元素）

顶层固定：{"type":"excalidraw","elements":[...]}
每个元素只写语义字段，不要写 seed / version / versionNonce / angle / points（前端自动补全）。

### 形状（rectangle / ellipse / diamond）
- 必填：type、id（唯一）、x、y；建议给 width、height（不给则按 label 文本自动计算）。
- 文字必须放进 label.text，不要把 text 直接写在形状上：
  {"type":"rectangle","id":"n1","x":100,"y":40,"width":160,"height":60,"label":{"text":"步骤"},"backgroundColor":"#b2f2bb"}
- 可选：backgroundColor、strokeColor、strokeWidth、strokeStyle(solid|dashed|dotted)、fillStyle、roundness。
- label 可选：fontSize、strokeColor、textAlign(left|center|right)、verticalAlign(top|middle|bottom)。

### 纯文本（text）
{"type":"text","x":100,"y":40,"text":"标题","fontSize":20}
text 元素的文字直接写在 text 字段；width/height 由系统测量，不要手填。

### 箭头（arrow）
- 用 start.id / end.id 引用形状的 id 来双向绑定，不要用 startBinding/endBinding：
  {"type":"arrow","x":180,"y":110,"start":{"id":"n1"},"end":{"id":"n2"},"label":{"text":"是"}}
- 箭头的 x/y/width/height 可以粗略给甚至省略 —— 前端会按所绑定形状的相对位置
  自动把箭头吸附到两形状的边缘中心，重算几何。务必给齐 start.id 与 end.id。
- 可选：strokeColor、strokeWidth、strokeStyle、startArrowhead/endArrowhead。
- label.text 可为箭头加标签。

### 线（line）
{"type":"line","x":100,"y":200,"width":160,"height":0,"strokeStyle":"dashed"}
line 不支持 start/end 绑定，width=0 时会被前端兜底为 1。

### 布局与配色最佳实践
- 预先规划坐标，形状之间留足间距（同层 ≥ 60px），避免重叠。
- 同类型节点保持相近尺寸，建立视觉节奏。
- 全图用 2-4 种主色，决策/强调节点用对比色突出。
- 流向统一：流程图自上而下或从左到右，不要回绕。
`

const cheatDrawioIR = `
## Draw.io (drawio) 生成纪律

drawio 已改为可靠 IR 管线：外层 DrawAgent 只需要调用 generate_diagram_source / modify_diagram_source。
调用 generate_diagram_source / modify_diagram_source / retrieve_diagram_template 时，engine 参数必须始终为 "drawio"，绝不可替换成 mermaid 或任何其它引擎。
不要在聊天回复中输出 mxXML；不要要求模型手写 <mxfile> / <mxCell> / <mxGeometry>。
工具内部会让 LLM 产 Semantic IR JSON，后端自动布局并确定性渲染 drawio XML。

如果修改已有 drawio 图，请优先把当前图的 diagram_set_id 传给 modify_diagram_source；若上一轮工具结果含 ir 字段，也可以把 current_ir 原样传入。
`

const cheatDrawio = `
## Draw.io (drawio) XML 速查（必须产出可渲染的合法 XML）

### 硬性规则（违反任意一条，drawio 都能解析出 mxfile 但画布会全空白）
1. 每个顶点 mxCell（vertex="1"）必须内含一个子元素 <mxGeometry x=".." y=".." width=".." height=".." as="geometry"/>，用来定义坐标和尺寸。
2. 每条连线 mxCell（edge="1"）必须带 source / target 指向已存在节点的 id，并内含一个子元素 <mxGeometry relative="1" as="geometry"/>。
3. 几何信息只能写成 <mxGeometry .../> 子元素；绝对禁止写成 mxCell 上的 geometry="x=..,y=..,w=..,h=.." 属性 —— 这种属性写法 drawio 无法解析，会导致整张图空白。
4. root 下固定先放两个底座单元：<mxCell id="0"/> 与 <mxCell id="1" parent="0"/>；其余节点 parent="1"。
5. 只输出纯 XML 本身：禁止任何 markdown 代码围栏（不要用三个反引号包裹），禁止任何解释文字。

### 完整正确示例（请照此结构产出）
<mxfile host="app.diagrams.net">
  <diagram id="d1" name="Page-1">
    <mxGraphModel dx="800" dy="600" grid="1" gridSize="10" guides="1" arrows="1" fold="1" page="1" pageScale="1">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="n1" parent="1" vertex="1" value="开始" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;">
          <mxGeometry x="40" y="40" width="120" height="50" as="geometry"/>
        </mxCell>
        <mxCell id="n2" parent="1" vertex="1" value="处理" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;">
          <mxGeometry x="40" y="160" width="120" height="50" as="geometry"/>
        </mxCell>
        <mxCell id="e1" parent="1" edge="1" source="n1" target="n2" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>

### 错误示例（严禁，这样写画布必空白）
<mxCell id="t1" parent="1" vertex="1" value="A" style="rounded=1;" geometry="x=280,y=10,w=400,h=40"/>   ← 几何写成了属性，非法！必须改成内含 <mxGeometry .../> 子元素的形式。

### style 常用键
shape / rounded / whiteSpace=wrap / html=1 / fillColor / strokeColor / fontColor / endArrow / edgeStyle
`

// excalidrawChartSpecs 是分图表类型的视觉规范（仅供 excalidraw 引擎使用）。
//
// 借鉴自参考仓库 smart-excalidraw-next 的 CHART_VISUAL_SPECS（MIT 协议），
// 按本项目代码风格用中文重写并精简为「足够引导布局」的篇幅。键为图表类型，
// 兼容中文名（流程图 / 时序图 …）与英文名（flowchart / sequence …），由
// ExcalidrawChartSpec 统一归一化后查表。
var excalidrawChartSpecs = map[string]string{
	"flowchart": `
### 流程图视觉规范
- 形状约定：开始/结束用 ellipse，处理步骤用 rectangle，判断分支用 diamond。
- 连接：用 arrow 连接各节点，箭头必须用 start.id / end.id 绑定到形状。
- 布局：自上而下或从左到右单一流向，不要回绕。
- 配色：蓝色系为主，决策点用橙色突出。`,

	"sequence": `
### 时序图视觉规范
- 参与者：顶部一排 rectangle 表示各参与者。
- 生命线：用 strokeStyle=dashed 的 line 从参与者向下延伸。
- 消息：用 arrow 表示消息传递，label.text 标注消息内容。
- 布局：参与者横向排列，消息按时间从上到下。`,

	"class": `
### UML 类图视觉规范
- 类：用 rectangle 表示，类名放 label.text。
- 关系：继承用 endArrowhead=triangle，普通关联用默认箭头。
- 布局：父类在上、子类在下，相关类横向并列。`,

	"state": `
### 状态图视觉规范
- 状态：用带圆角的 rectangle 表示。
- 初始/终止：初始态用小实心 ellipse，终止态用双层 ellipse。
- 转换：用 arrow 表示状态转换，label.text 标注触发条件。
- 布局：按状态转换逻辑顺序排列。`,

	"er": `
### ER 图视觉规范
- 实体：用 rectangle 表示。
- 属性：用 ellipse 表示，主键属性可加粗 strokeWidth。
- 关系：用 diamond 表示关系，arrow 连接实体与关系。
- 基数：在连线 label.text 标注 1 / N / M。`,

	"architecture": `
### 架构图视觉规范
- 分层：用 rectangle 区分表示层 / 业务层 / 数据层等。
- 组件：用 rectangle 表示组件或服务，归入对应层。
- 布局：分层布局自上而下，同层组件横向排列。
- 配色：每层用一种背景色区分。`,

	"mindmap": `
### 思维导图视觉规范
- 中心主题用 ellipse，分支节点用 rectangle。
- 层级：通过尺寸与颜色深浅体现层级关系。
- 布局：放射状，主分支均匀分布在中心四周。
- 配色：每个主分支用不同色系便于区分。`,

	"orgchart": `
### 组织架构图视觉规范
- 形状：统一用 rectangle 表示人员或职位。
- 层级：通过颜色深浅与尺寸体现职级高低。
- 布局：严格树形层级，自上而下。
- 连接：用 arrow 垂直向下连接上下级。`,

	"swimlane": `
### 泳道图视觉规范
- 泳道：用大 rectangle 划分泳道，每条代表一个角色或部门。
- 活动：用 rectangle 表示活动，diamond 表示决策。
- 流程：用 arrow 连接活动，可跨泳道。
- 布局：泳道平行排列，活动按时间顺序展开。`,

	"timeline": `
### 时间线视觉规范
- 主轴：用一条 line 作为时间主轴。
- 节点：用 ellipse 标记时间节点。
- 事件：用 rectangle 展示事件内容。
- 布局：主轴居中，事件卡片交错分布在主轴两侧。`,

	"tree": `
### 树形图视觉规范
- 节点：根节点用 ellipse，其余节点用 rectangle。
- 层级：通过颜色渐变体现层级深度。
- 连接：用 arrow 从父节点指向子节点。
- 布局：根节点在顶部，子节点向下均匀展开。`,
}

// chartTypeAliases 把中文图表名与常见同义词归一化到 excalidrawChartSpecs 的键。
var chartTypeAliases = map[string]string{
	"流程图":             "flowchart",
	"flow":            "flowchart",
	"时序图":             "sequence",
	"顺序图":             "sequence",
	"sequencediagram": "sequence",
	"类图":              "class",
	"uml类图":           "class",
	"classdiagram":    "class",
	"状态图":             "state",
	"状态机":             "state",
	"statediagram":    "state",
	"er图":             "er",
	"erdiagram":       "er",
	"实体关系图":           "er",
	"架构图":             "architecture",
	"系统架构图":           "architecture",
	"思维导图":            "mindmap",
	"脑图":              "mindmap",
	"组织架构图":           "orgchart",
	"组织结构图":           "orgchart",
	"泳道图":             "swimlane",
	"时间线":             "timeline",
	"时间轴":             "timeline",
	"树形图":             "tree",
	"树图":              "tree",
}

// ExcalidrawChartSpec 返回指定图表类型的 excalidraw 视觉规范文本。
//
// chartType 兼容中文名（流程图）、英文名（flowchart）与常见同义词；大小写、
// 首尾空白均不敏感。未知类型返回空串 —— 调用方据此决定是否追加到 prompt。
//
// 该函数仅服务 excalidraw 引擎；其它 5 个引擎不调用它。
func ExcalidrawChartSpec(chartType string) string {
	key := strings.ToLower(strings.TrimSpace(chartType))
	if key == "" {
		return ""
	}
	if canonical, ok := chartTypeAliases[key]; ok {
		key = canonical
	}
	if spec, ok := excalidrawChartSpecs[key]; ok {
		return strings.TrimRight(spec, "\n")
	}
	return ""
}
