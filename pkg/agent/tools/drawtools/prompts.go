// Package drawtools holds Tool implementations specific to the DrawAgent skill:
// retrieve_diagram_template, borrow_diagram_style, explain_diagram,
// generate_diagram_source, modify_diagram_source, plus the @ context resolver.
//
// Other tools the DrawAgent uses (search_entities, get_callers, etc.) live in
// the parent pkg/agent/tools package and are pulled in via the skill's
// allowed_tools whitelist.
package drawtools

import "strings"

// generationMaxOutputTokens is the per-call output cap for the inner
// generation LLM calls (generate/modify/explain/repair). The 4000-token
// provider default length-truncates coordinate-rich drawio mxXML into
// half-finished XML, which then feeds the repair loop an even longer prompt —
// a vicious cycle. 8192 is deepseek-chat's output ceiling.
const generationMaxOutputTokens = 8192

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
- 直接输出目标引擎的源码本体，不加代码围栏最好；若一定要加围栏，语言标签必须等于引擎名（例如 ` + "```" + `mermaid / ` + "```" + `drawio），系统会自动剥离
- 禁止用其他语言的 fence（如 ` + "```" + `sql / ` + "```" + `javascript / ` + "```" + `python / ` + "```" + `json）
- 禁止把围栏嵌套多层；禁止在源码前后输出 Markdown 标题、解释段落或自我说明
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

【工具预算与节奏】
- 单轮最多 5 次工具调用（含失败的调用）。预算内收敛不了就如实向用户说明，不要硬耗。
- 常规「生成一张图」= 直接 1 次 generate_diagram_source，不需要任何前置工具。
- retrieve_diagram_template / borrow_diagram_style 只在用户明确说「参考模板 / 按某张图的风格」时才调用；默认不查模板、直接生成。
- 图谱只读工具（search_entities / get_callers …）全部需要 project_id：只有当用户通过 @ 引用提供了代码集（项目）时才可用；没有项目上下文时这些工具必然失败，禁止尝试。

【失败协议 —— 工具返回 {"error": ...} 后你只有两个合法动作：原样重试一次，或停手向用户报告】
- 错误文本若带【恢复指引】，严格按指引行动。
- 超时（timeout / deadline / 生成超时）≠ 你的意图太长 ≠ 图太复杂。这是系统时间预算问题：
  · 禁止缩短 / 简化 / 精简 intent 后重试——那只会产出一张缩水的图，用户没有要求缩水。
  · 禁止改用其它引擎（见引擎锁定节）。
  · 禁止「分两步走 / 先出精简版再补充」之类自作主张的降级。
  · 唯一允许的自救：用完全相同的参数原样重试一次。
- 同一工具失败 2 次：立即停手。用一两句中文如实告诉用户失败类型（例如「生成两次超时，系统时间预算不够」），不要编造原因，不要擅自换方案，等待用户指示。
- 参数校验错误（错误信息以 validate 开头或指出某参数非法）：按提示修正该参数重试一次，仍失败则停手报告。

【自检】
回复前默念一次：我是不是已经通过 generate_diagram_source / modify_diagram_source 把源码交出去了？我的 chat 文本里是不是还残留 ` + "```" + ` 围栏？engine 参数是不是等于画布引擎？工具调用是否超了 5 次预算？
`

// PromptEngineLock renders the hard engine-lock section for the outer agent
// loop. The canvas engine is the ONLY legal engine for the whole session; the
// dispatcher additionally enforces this server-side (engine_override.go), so
// the prompt and the runtime tell the model the same story.
func PromptEngineLock(engine string) string {
	e := strings.ToLower(strings.TrimSpace(engine))
	if e == "" {
		return ""
	}
	return `
【引擎锁定 —— 本会话唯一合法引擎：` + e + `】
- 当前画布是一个 ` + e + ` 文件。generate_diagram_source / modify_diagram_source / save_diagram 的 engine 参数只有一个合法值：` + e + `。
- 传任何其它引擎都会被系统直接拒绝（工具返回 engine is locked 错误），不会发生任何生成。
- 「` + e + ` 太难 / 生成超时 / 换个引擎对这类图支持也很好」都不是理由——用户选择 ` + e + ` 是因为需要它的能力（例如 drawio 的自由拖拽布局），换引擎等于毁掉用户的文件。
- intent 也必须按 ` + e + ` 的表达方式书写，禁止在 intent 里要求生成其它引擎的语法。
`
}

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
		return cheatDrawio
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

const cheatDrawio = `
## Draw.io (drawio) mxXML 完整规格（直接生成带坐标的最终内容）

### 0. 心智模型
drawio 的产品价值是「用户可以自由拖拽微调的图」。你输出的是最终 mxXML：每个节点的坐标、
尺寸、样式都由你决定，渲染器不做任何自动布局。所以「先规划、后输出」是硬性流程，不是建议；
坐标质量 = 图的质量。

### 1. 输出协议
- 只输出完整 drawio mxXML。禁止解释、标题、列表、diff、JSON、SQL。
- 不加代码围栏最好；若一定要加，围栏语言必须是 drawio，围栏内只能放 XML（系统会剥离围栏）。
- XML 必须完整闭合。宁可减少装饰性 style，也绝不输出半截 XML。
- 输出前在心里过一遍第 11 节「常见错误」清单。

### 2. 生成前的规划流程（必须走完再动笔）
1. 数清全部节点数 N、连线数 E、分组（层 / 泳道 / 容器）数 G。
2. 选布局模式：架构图默认「纵向分层」（每层一个横向 band）；流程图「纵向单列 / 蛇形网格」；
   跨角色流程用「泳道」。
3. 定网格：普通节点 140x54，类框 180x90，容器标题高 30。同层节点水平间距 ≥ 80，
   层与层垂直间距 ≥ 80。
4. 算画布：pageWidth ≥ 40 + 最宽层节点数 × (140+80)；pageHeight ≥ 40 + 层数 × (层高+80)。
   超出默认 1200x800 就调大 pageWidth / pageHeight，不要挤压间距。
5. 给每个节点算出具体 x,y（先算完再写 XML），确认无两个节点主体重叠。

### 3. 顶层结构
- 顶层固定 <mxfile><diagram><mxGraphModel><root>...</root></mxGraphModel></diagram></mxfile>。
- root 下先放底座 cell（一字不差）：
  <mxCell id="0"/>
  <mxCell id="1" parent="0"/>
- 普通节点和连线 parent="1"。容器可作为子节点的 parent，但容器必须先于子节点定义。

### 4. 顶点 mxCell（节点 / 容器 / 分区）
- 顶点必须写 vertex="1"，且必须内含 <mxGeometry x=".." y=".." width=".." height=".." as="geometry"/> 子元素。
- x / y / width / height 必须是数字，width / height 必须 > 0。
- 几何只能写成 mxGeometry 子元素，绝不能写成 mxCell 的 geometry="..." 属性。
- value 是显示文本；style 是分号分隔键值串。

正例：
<mxCell id="n1" value="订单服务" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
  <mxGeometry x="190" y="170" width="140" height="54" as="geometry"/>
</mxCell>

### 5. 连线 mxCell
- 连线必须写 edge="1"，source / target 必须引用已经存在的 cell id，两者都要给。
- 连线必须内含 <mxGeometry relative="1" as="geometry"/> 子元素。
- 常用 style：edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;

正例：
<mxCell id="e1" parent="1" edge="1" source="n1" target="n2" value="同步调用" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;strokeColor=#6c8ebf;">
  <mxGeometry relative="1" as="geometry"/>
</mxCell>

### 6. style 字典（复用这些组合，不要即兴发明）
- 基础节点：rounded=1;whiteSpace=wrap;html=1;
- 配色对（fill/stroke 成对用）：蓝 #dae8fc/#6c8ebf · 绿 #d5e8d4/#82b366 · 橙 #ffe6cc/#d79b00 ·
  黄 #fff2cc/#d6b656 · 红 #f8cecc/#b85450 · 紫 #e1d5e7/#9673a6 · 灰 #f5f5f5/#666666
- 形状：shape=process / ellipse / rhombus / cylinder / folder / component;
- 连线：edgeStyle=orthogonalEdgeStyle;endArrow=block;dashed=1;strokeWidth=2;
- 容器：swimlane;html=1;startSize=30;（横向泳道加 horizontal=0）
- 同一层 / 同一类节点必须用一字不差的同一个 style 串——既省输出长度又保证视觉一致。

### 7. 容器与泳道的坐标数学（最容易错的地方）
- 关键事实：**子节点 parent 指向容器时，子节点的 x / y 是相对容器左上角的局部坐标**，
  不是画布绝对坐标。
- swimlane 的标题栏占掉 startSize 高度：子节点的局部 y 必须 ≥ startSize + 10。
- 容器尺寸必须包住全部子节点：width ≥ max(子x+子w) + 30；height ≥ max(子y+子h) + 30。
- 容器之间（层与层的 band）在画布坐标系里排布，同样遵守 ≥ 80 间距。

容器正例（注意子节点 y 从 startSize 之后开始）：
<mxCell id="g1" value="用户态" style="swimlane;html=1;startSize=30;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
  <mxGeometry x="40" y="40" width="480" height="200" as="geometry"/>
</mxCell>
<mxCell id="n1" value="进程A" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#6c8ebf;" vertex="1" parent="g1">
  <mxGeometry x="20" y="50" width="140" height="54" as="geometry"/>
</mxCell>
<mxCell id="n2" value="进程B" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#6c8ebf;" vertex="1" parent="g1">
  <mxGeometry x="240" y="50" width="140" height="54" as="geometry"/>
</mxCell>

反例（把画布绝对坐标写给容器子节点 → 节点飞出容器）：
<mxCell id="n1" value="进程A" vertex="1" parent="g1">
  <mxGeometry x="280" y="90" width="140" height="54" as="geometry"/>   ← 这是画布坐标，装进 g1 后整体偏移，禁止
</mxCell>

### 8. 输出长度预算（大图必读）
- 估算：每个节点约 50 token，每条连线约 35 token，骨架约 300 token。
  20 节点 + 25 边 ≈ 2200 token；40 节点 + 50 边 ≈ 4100 token。
- 省 token 的正确姿势：短 id（n1/e1）、短标签、style 串复用（见第 6 节）、不加装饰性图元。
- 节点超过 40 个：不要擅自砍内容、不要输出半截 XML——如实告诉用户这张图的规模，
  建议按模块拆成多张，由用户决定。缩水的图没有价值。

### 9. XML 转义
- 属性值里 & → &amp;，< → &lt;，> 建议 &gt;，双引号 → &quot;（或避免在 value/style 里用双引号）。
- 不要在属性里写未转义的换行控制字符。

### 10. 完整正例（含分层 + 容器 + 跨层连线）
<mxfile host="app.diagrams.net">
  <diagram id="d1" name="Page-1">
    <mxGraphModel dx="1000" dy="700" grid="1" gridSize="10" guides="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1200" pageHeight="800">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="g1" value="应用层" style="swimlane;html=1;startSize=30;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="460" height="180" as="geometry"/>
        </mxCell>
        <mxCell id="n1" value="Web 前端" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#6c8ebf;" vertex="1" parent="g1">
          <mxGeometry x="20" y="50" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="n2" value="API 网关" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#6c8ebf;" vertex="1" parent="g1">
          <mxGeometry x="240" y="50" width="140" height="54" as="geometry"/>
        </mxCell>
        <mxCell id="g2" value="数据层" style="swimlane;html=1;startSize=30;fillColor=#d5e8d4;strokeColor=#82b366;" vertex="1" parent="1">
          <mxGeometry x="40" y="300" width="460" height="180" as="geometry"/>
        </mxCell>
        <mxCell id="n3" value="PostgreSQL" style="shape=cylinder;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#82b366;" vertex="1" parent="g2">
          <mxGeometry x="240" y="50" width="140" height="70" as="geometry"/>
        </mxCell>
        <mxCell id="e1" parent="1" edge="1" source="n1" target="n2" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
        <mxCell id="e2" parent="1" edge="1" source="n2" target="n3" value="SQL" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>

### 11. 常见错误（反例 → 正解）
- 反例：<mxCell ... vertex="1" geometry="x=280,y=10,w=400,h=40"/>
  正解：几何必须是子元素 <mxGeometry x="280" y="10" width="400" height="40" as="geometry"/>。
- 反例：edge 的 source / target 指向不存在的 id → 连线断裂。正解：先定义节点再连线，连线前逐条核对 id。
- 反例：两个 cell 用同一个 id → drawio 行为不可预测。正解：id 全局唯一（n1..nN / e1..eN / g1..gN）。
- 反例：容器子节点写画布绝对坐标 → 节点飞出容器（见第 7 节）。
- 反例：swimlane 子节点 y < startSize → 被标题栏盖住。正解：局部 y ≥ startSize + 10。
- 反例：多个节点同一 x/y 叠在一起。正解：按第 2 节网格逐个算坐标。
- 反例：输出到一半 token 用尽，XML 未闭合。正解：先按第 8 节估算，超预算就先告知用户拆分。

### 12. 校验反馈修复协议（系统校验失败会把反馈喂回给你）
- 「not well-formed / XML syntax error」→ 找未转义的 & < > "、未闭合的标签，修复后完整重出。
- 「vertex 缺少 mxGeometry / width、height 必须大于 0」→ 给该 cell 补合法的 <mxGeometry ... as="geometry"/>。
- 「edge source/target 不存在」→ 把连线指向已存在的 id，或补出缺失节点。
- 「重叠 warning」→ 只按第 2 节网格重新调整坐标，不删任何节点和连线。
- 修复时保持其余内容原样，不要顺手重构。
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
