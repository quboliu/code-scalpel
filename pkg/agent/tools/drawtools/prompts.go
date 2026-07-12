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

// generationTemperature pins the inner generation/repair LLM calls to a low
// sampling temperature. 业界共识（flowchart-fun / mermaid-fixer / flowchartai
// 均为 0.1-0.3）：语法严格型 DSL 输出在高温下退化极快；此前内层调用未设温度，
// 走 provider 默认值。
const generationTemperature = 0.2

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

【生成前规划 —— 动笔前先在心里过三问，不要把规划写进输出】
1. 图类型选对了吗？（对照引擎规格第 1 节的选型/意图映射）
2. 分几层、怎么分组？（超过 8 个节点必须分层/分组；每个节点归属哪一层先定下来）
3. 主流向是什么？（单一方向贯穿全图，回绕/交叉在规划阶段消除，而不是画完再修）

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

// cheatMermaid：七节规格（选型/布局/语法/配色/few-shot/pitfalls/反例）。
// 禁符号清单与双引号规则来自 flowchartai + mermaid-fixer 实战共识（覆盖绝大多数渲染失败）；
// 防同名环来自 swark；classDiagram 嵌套类补丁来自 vscode-mermAId。
const cheatMermaid = `
## Mermaid 引擎规格

### 1. 图类型选型（首行决定，不可省略也不能写错）
- flowchart TD / LR / BT / RL：流程、决策、架构
- sequenceDiagram：时序、消息、调用链
- classDiagram：类图、接口、继承
- stateDiagram-v2：状态机、状态转移
- erDiagram：数据库 ER / 表结构（MySQL / PostgreSQL 一律用它，禁止 SQL DDL）
- gantt / pie / journey / mindmap / timeline / quadrantChart / gitGraph
意图映射兜底：数据库/表/外键/主键 → erDiagram；流程/步骤/决策 → flowchart；时序/调用/消息 → sequenceDiagram；类/继承/接口 → classDiagram；状态/转移 → stateDiagram-v2。

### 2. 方向与分层（布局质量的第一决定因素）
- 架构图/依赖图用 flowchart LR（从左到右分层：入口 → 服务 → 存储）；流程图/审批流用 flowchart TD。
- 节点超过 8 个必须用 subgraph 分层分组；subgraph 内可用 direction 单独设方向；嵌套不超过 3 层。
- subgraph 标题与内部任何节点绝不同名——同名会制造渲染环导致整图崩溃。
- 主流向保持单向（左到右或上到下），回绕边通过重排层级消除。

### 3. 语法速查
节点形状：A[方框] B(圆角) C{菱形判断} D((圆)) E[[子流程]] F[(数据库圆柱)]
连线：--> 实线箭头；---> 长实线；-->|"标签"| 带标签；-.-> 虚线；==> 粗线；<--> 双向；--o 圆头；--x 叉头
线条样式：linkStyle 0 stroke-width:3px,stroke:red（索引=连线声明顺序，从 0 起，不得超界）
子图：subgraph 分组名 ... end；子图内 direction LR 可单设方向
erDiagram 关系符：||--|| 一对一；||--o{ 一对多（零或多）；||--|{ 一对多（一或多）；}o--o{ 多对多

### 4. 语义配色字典（classDef 定义一次，同类节点必须挂同一 class）
classDef core fill:#dae8fc,stroke:#6c8ebf,stroke-width:2px        核心流程/主步骤
classDef decision fill:#ffe6cc,stroke:#d79b00,stroke-width:2px    决策/分支/网关
classDef okend fill:#d5e8d4,stroke:#82b366,stroke-width:2px       起止/成功/终态
classDef err fill:#f8cecc,stroke:#b85450,stroke-width:2px         错误/告警/重试
classDef store fill:#fff2cc,stroke:#d6b656,stroke-width:2px       数据/存储
classDef ext fill:#e1d5e7,stroke:#9673a6,stroke-width:2px         外部系统/第三方
用法：class A,B core 或节点后 :::core。全图配色只从这套字典取，不要即兴发明颜色。

### 5. 完整示例

架构图（分层 + 分组 + 配色）：
flowchart LR
  subgraph 接入层
    GW[API 网关]
  end
  subgraph 服务层
    ORDER[订单服务]
    PAY[支付服务]
  end
  subgraph 存储层
    DB[(PostgreSQL)]
    MQ[(消息队列)]
  end
  GW --> ORDER
  GW --> PAY
  ORDER --> DB
  ORDER -.->|"异步"| MQ
  PAY --> DB
  class GW core
  class ORDER,PAY core
  class DB,MQ store
  classDef core fill:#dae8fc,stroke:#6c8ebf
  classDef store fill:#fff2cc,stroke:#d6b656

erDiagram（数据库需求必用，属性可带 PK/FK 与注释）：
erDiagram
    USER ||--o{ ORDER : "下单"
    ORDER ||--|{ ORDER_ITEM : "包含"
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
        string status "pending|paid|shipped"
    }

sequenceDiagram（参与者先声明，alt/loop 配对 end）：
sequenceDiagram
    autonumber
    participant C as 客户端
    participant S as 服务端
    participant DB as 数据库
    C->>S: POST /login
    activate S
    S->>DB: 查询用户
    DB-->>S: 用户行
    Note over S: 校验密码 hash
    alt 密码正确
        S-->>C: 200 token
    else 密码错误
        S-->>C: 401
    end
    deactivate S

### 6. Pitfalls 负面清单（每条都是真实渲染失败模式，硬约束）
- 节点文本内的 () （） 【】 《》 <> : ; 引号等符号是渲染失败第一杀手：首选改写去掉；确须保留时整个文本用双引号包裹，如 A["校验(可选)"]。
- 中文或多词边标签必须双引号：-->|"是"| 或 B -- "未命中" --> C。
- sequenceDiagram：所有参与者必须先用 participant 声明（中文名配 as 别名）；alt/opt/loop/par 必须配对 end；activate 与 deactivate 必须成对。
- classDiagram 不支持嵌套类定义——把内部类拆成独立类，用关联加基数表达（如 Outer "1" --> "0..*" Inner）。
- erDiagram 关系行的冒号标签必须双引号：USER ||--o{ ORDER : "下单"。
- 禁止 SQL DDL（CREATE TABLE / ALTER / INSERT）；禁止省略图类型首行；禁止在 mermaid 源码里混入任何其他语言围栏。

### 7. 反例 → 正解
- A[获取数据(get_id)]           → A["获取数据 get_id"] 或 A[获取数据]
- B -- 未命中 --> C             → B -- "未命中" --> C
- subgraph 订单 内含节点 订单[订单]  → subgraph 订单层 内含节点 ORDER[订单]
- class Outer 内嵌 class Inner  → 两个独立 class，Outer "1" --> "1" Inner
`

// cheatPlantuml：七节规格。skinparam 粗细/间距与 linetype ortho 吸收自 seed 加长版；
// activate/deactivate 配对 pitfall 修正了旧 seed 示例中的真实错误。
const cheatPlantuml = `
## PlantUML 引擎规格

### 1. 文档边界与选型（必配对，类型必须匹配内容）
- @startuml / @enduml：通用 UML（时序、类、组件、用例、对象）
- @startmindmap / @endmindmap；@startwbs / @endwbs；@startgantt / @endgantt
- @startjson / @endjson（JSON 可视化，嵌套不超过 6 层）
时序、类、活动图一律用 @startuml；活动图新语法（start/:步骤;/stop）也在 @startuml 内。

### 2. 布局指导
- left to right direction：架构/组件图改为横向分层。
- skinparam linetype ortho：正交直角连线（架构图推荐）；polyline 折线。
- 强制方向连线：-up-> -down-> -left-> -right->。
- 间距与密度：skinparam ranksep 60（层间距）、nodesep 40（同层间距）、Padding 10、ParticipantPadding 20。
- 复杂时序超过 30 个交互必须拆分，不要硬塞一张图。

### 3. 语法速查
- 时序角色：actor / participant / boundary / control / entity / database，中文名配 as 别名。
- 连线：-> 实线，--> 虚线返回；activate X / deactivate X 控制生命线（必须成对）。
- 分组：group 标题 ... end；box "外部系统" #fff2cc ... end box；package "业务层" { ... }；namespace x { ... }。
- 类图：abstract class / interface / extends / implements；可见性 + 公有 - 私有 # 保护。
- 样式：skinparam defaultFontSize 13、defaultFontStyle bold、ArrowThickness 2、ArrowColor #444。

### 4. 语义配色字典（成分色跟全局字典一致）
- 核心流程/服务：#dae8fc（描边 #6c8ebf）；决策/网关：#ffe6cc（#d79b00）；起止/成功：#d5e8d4（#82b366）
- 错误/告警：#f8cecc（#b85450）；数据/存储：#fff2cc（#d6b656）；外部系统：#e1d5e7（#9673a6）
用法：participant "订单服务" as ORDER #dae8fc；rectangle "网关" #dae8fc；box "第三方" #e1d5e7。

### 5. 完整示例

时序图：
@startuml
skinparam defaultFontSize 13
skinparam sequenceArrowThickness 2
actor       用户        as U
participant "Web 前端"  as FE #dae8fc
participant "API 服务"  as API #dae8fc
database    "PostgreSQL" as DB #fff2cc
U   -> FE  : 点击登录
FE  -> API : POST /auth/login
activate API
API -> DB  : SELECT user
DB --> API : user row
alt 认证成功
    API --> FE : 200 token
else 认证失败
    API --> FE : 401
end
deactivate API
@enduml

活动图（泳道）：
@startuml
|#e1d5e7|用户|
start
:填写表单;
|#dae8fc|系统|
:校验输入;
if (合法?) then (是)
  :保存记录;
else (否)
  :返回错误;
endif
stop
@enduml

类图：
@startuml
abstract class Animal {
    + name : String
    # {abstract} speak() : void
}
class Dog extends Animal {
    + speak() : void
}
@enduml

### 6. Pitfalls 负面清单
- @startXXX 与 @endXXX 必须配对且类型一致（@startuml 配 @enduml，不能混）。
- activate X 必须有对应的 deactivate X，且只对已激活的参与者 deactivate。
- alt/else/end、opt/end、loop/end、group/end、box/end box 全部必须闭合。
- 含空格或中文的参与者名必须加引号并用 as 起别名，后续消息只用别名。
- 消息行格式固定：别名 -> 别名 : 文本；冒号后才是文本，文本里再有冒号无需转义但不要再写箭头符号。
- 不支持任意坐标定位（想精确摆位应建议用户换 drawio/excalidraw，而不是硬凑）。

### 7. 反例 → 正解
- participant 订单 服务      → participant "订单 服务" as ORDER
- activate API 后 deactivate DB → deactivate API（谁激活就注销谁）
- @startclass ... @enduml    → @startuml ... @enduml（类图直接写在 uml 边界内）
`

// cheatGraphviz：七节规格。splines=ortho/nodesep/ranksep/cluster/rank=same/record
// 全部吸收自 seed 加长版。
const cheatGraphviz = `
## Graphviz DOT 引擎规格

### 1. 图类型声明
- digraph G { ... } 有向图（最常用）；graph G { ... } 无向图（边用 --）。
- 分组框：subgraph cluster_名 { label="..."; ... }——名称必须以 cluster_ 开头才会绘框。

### 2. 布局指导
- rankdir=LR 架构图/依赖图横向分层；TB（默认）流程纵向。
- splines=ortho 直角拐弯（架构图推荐）；curved 弧线；polyline 折线。
- nodesep=0.8 同层间距；ranksep=0.6 层间距——控制视觉密度的核心参数。
- { rank=same; A; B; } 强制同层；rank=min 置顶、rank=max 置底。
- 跨 cluster 的边必须声明在所有 cluster 之外的外层。

### 3. 语法速查
- 节点：A [label="服务 A", shape=box, style="rounded,filled", fillcolor="#dae8fc", color="#6c8ebf", penwidth=1.5, fontsize=13]
- shape 常用：box / ellipse / diamond / cylinder（数据库）/ folder / record / plaintext
- 边：A -> B [label="调用", style=dashed, arrowhead=open, penwidth=2, color="#555"]；dir=both 双向；dir=none 无向
- 多行文字：label="行一\n行二"；record 节点：label="{User | id: int\l name: string\l}"（\l 左对齐换行）
- 全局默认：node [shape=box, style="rounded,filled"] 与 edge [fontsize=11] 放图首。

### 4. 语义配色字典（fillcolor / color 成对使用）
- 核心流程 #dae8fc/#6c8ebf；决策 #ffe6cc/#d79b00；起止成功 #d5e8d4/#82b366
- 错误告警 #f8cecc/#b85450；数据存储 #fff2cc/#d6b656；外部系统 #e1d5e7/#9673a6
cluster 分组框用同系浅色 fillcolor + 深色 color，label 字色与描边同色。

### 5. 完整示例（分层架构 + 分组 + 配色）
digraph G {
    rankdir = LR;
    splines = ortho;
    nodesep = 0.8;
    ranksep = 0.6;
    node [shape=box, style="rounded,filled", fontsize=13];
    edge [fontsize=11, color="#555555"];

    subgraph cluster_frontend {
        label = "前端层";
        style = filled;
        fillcolor = "#e1d5e7";
        color = "#9673a6";
        UI [label="用户界面", fillcolor="#dae8fc", color="#6c8ebf"];
        SPA [label="单页应用", fillcolor="#dae8fc", color="#6c8ebf"];
        UI -> SPA;
    }
    subgraph cluster_backend {
        label = "后端层";
        style = filled;
        fillcolor = "#d5e8d4";
        color = "#82b366";
        API [label="REST API", fillcolor="#dae8fc", color="#6c8ebf"];
        DB [label="PostgreSQL", shape=cylinder, fillcolor="#fff2cc", color="#d6b656"];
        API -> DB;
    }
    SPA -> API [label="HTTP"];
}

### 6. Pitfalls 负面清单
- subgraph 不带 cluster_ 前缀不会绘框（想要分组框必须 cluster_ 开头）。
- 中文 label 必须加双引号；节点 id 用 ASCII（字母数字下划线），中文放 label。
- 边引用未声明的节点会静默创建游离节点——所有节点先声明再连线。
- record 的 label 内 | 与 {} 是结构符号，文本中出现需 \ 转义。
- cluster 嵌套超过 3 层布局会不规整；深层级改用分层 rankdir + rank=same。
- penwidth/ranksep/nodesep 是密度三件套，图挤了先调这三个，不要乱挪节点。

### 7. 反例 → 正解
- subgraph frontend { ... }        → subgraph cluster_frontend { ... }
- A -> 订单服务                     → ORDER [label="订单服务"]; A -> ORDER
- cluster 内声明跨组边 SPA -> API  → 跨 cluster 边移到所有 cluster 之外声明
`

// cheatD2：七节规格。容器/跨容器点路径/序列图吸收自 seed；
// grid 布局与 classes 复用是本次新增（d2 对架构图的差异化能力）。
const cheatD2 = `
## D2 引擎规格

### 1. 基础与选型
D2 无顶层声明关键字，直接写节点与连线；序列图例外：首行 shape: sequence_diagram。
- 节点：A 或 B: 服务 B（冒号后是显示标签）
- 连线：A -> B 有向；A <- B 反向；A <-> B 双向；A -- B 无向；可链式 A -> B -> C
- 连线标签：A -> B: 调用

### 2. 布局指导
- direction: right 架构图横向分层（up/down/left/right，写在图首）。
- 分层靠容器：每层一个容器，层内节点，跨层连线用点路径。
- grid 布局（同类节点矩阵排布，架构图利器）：
  服务集: {
    grid-rows: 2
    grid-columns: 3
    s1: 服务1
    s2: 服务2
    s3: 服务3
    s4: 服务4
  }
- 容器嵌套不超过 4 层；节点标签尽量短，长标签会拉大间距。

### 3. 语法速查
- 形状：DB: 数据库 { shape: cylinder }；常用 cylinder / queue / hexagon / package / page / cloud / oval / circle / diamond；默认矩形。
- 节点样式：A: { style: { fill: "#dae8fc"; stroke: "#6c8ebf"; stroke-width: 2; font-size: 14; bold: true; border-radius: 8 } }
- 连线样式：A -> B: 调用 { style: { stroke: "#b85450"; stroke-width: 2; stroke-dash: 5 } }
- 容器：前端层: { UI: 用户界面; SPA: 单页应用; UI -> SPA }
- 跨容器连线用点路径：前端层.SPA -> 后端层.API: HTTP 请求
- classes 样式复用（定义一次，多节点挂载）：
  classes: {
    core: { style: { fill: "#dae8fc"; stroke: "#6c8ebf" } }
    store: { style: { fill: "#fff2cc"; stroke: "#d6b656" } }
  }
  API.class: core
  DB.class: store

### 4. 语义配色字典（经 classes 统一挂载，不要逐节点即兴填色）
core 核心流程 #dae8fc/#6c8ebf；decision 决策 #ffe6cc/#d79b00；okend 起止成功 #d5e8d4/#82b366；
err 错误告警 #f8cecc/#b85450；store 数据存储 #fff2cc/#d6b656；ext 外部系统 #e1d5e7/#9673a6。

### 5. 完整示例（分层架构）
direction: right
classes: {
  core: { style: { fill: "#dae8fc"; stroke: "#6c8ebf" } }
  store: { style: { fill: "#fff2cc"; stroke: "#d6b656" } }
  ext: { style: { fill: "#e1d5e7"; stroke: "#9673a6" } }
}
接入层: {
  GW: API 网关
  GW.class: core
}
服务层: {
  ORDER: 订单服务
  PAY: 支付服务
  ORDER.class: core
  PAY.class: core
}
存储层: {
  DB: PostgreSQL { shape: cylinder }
  MQ: 消息队列 { shape: queue }
  DB.class: store
  MQ.class: store
}
三方: {
  BANK: 银行网关
  BANK.class: ext
}
接入层.GW -> 服务层.ORDER
接入层.GW -> 服务层.PAY
服务层.ORDER -> 存储层.DB
服务层.ORDER -> 存储层.MQ: 异步
服务层.PAY -> 三方.BANK

序列图：
shape: sequence_diagram
浏览器 -> 网关: GET /api/data
网关 -> 缓存: HGET key
缓存 -> 网关: miss
网关 -> 数据库: SELECT
数据库 -> 网关: rows
网关 -> 浏览器: 200 JSON

### 6. Pitfalls 负面清单
- style / shape / direction / classes / grid-rows 等是保留关键字，不能用作节点名。
- 跨容器连线必须写全点路径（前端层.SPA），漏容器前缀会静默新建同名游离节点。
- 同一逻辑节点在容器内外重复声明会得到两个节点——一个节点只声明一次。
- 序列图不支持 alt/opt/loop 分支框，分支语义用连线标签或注释文本表达。
- 颜色值必须带引号："#dae8fc"；style 键值对之间用分号或换行分隔。
- D2 无 ranksep/nodesep 参数，间距靠布局引擎；图太挤时优先缩短标签、拆容器。

### 7. 反例 → 正解
- SPA -> API（两者在不同容器）   → 前端层.SPA -> 后端层.API
- direction: LR                  → direction: right（d2 用英文单词不用缩写）
- A: { fill: "#fee" }            → A: { style: { fill: "#fee" } }（样式必须包在 style 块内）
`

// cheatMarkmap：七节精简版（markmap 输入是普通 Markdown，机械面小，
// 重点是层级规则与文案纪律；配色由主题统一控制无需字典）。
const cheatMarkmap = `
## Markmap 引擎规格（输入是普通 Markdown）

### 1. 层级映射（核心规则）
- 一级标题 #：中心根节点，有且只有一个。
- ## / ### / ####：主干分支逐级展开；层级必须连续，不得从 # 跳到 ###。
- 列表项 - / * / 数字.：叶子分支；缩进（2 空格/层）表示父子。

### 2. 结构规划
- 根节点下 3-7 个主分支为宜；总深度不超过 4 层；同层分支保持结构对称。
- 分类体系/知识结构/大纲用 markmap；流程时序状态用 mermaid；精确拓扑用 d2/graphviz。

### 3. 节点文案纪律
- 每个节点一个短语（几个词），靠精炼取胜；不写整段解释。
- 支持行内 Markdown：粗体、行内代码、链接、斜体。
- 不支持块级元素（表格、代码块、引用块）——它们不会形成分支。
- 不支持横向连线与自定义配色（树状结构 + 主题统一控色）。

### 4. 完整示例
# 系统架构
## 前端
- 单页应用
- 状态管理
  - store
  - selector
## 后端
- REST API
- 鉴权
  - JWT
  - RBAC
## 数据层
- PostgreSQL
- Redis 缓存

### 5. Pitfalls 负面清单
- 多个一级标题会产生多个互不相连的图——根节点唯一。
- 标题层级断层（# 直接到 ###）会让层级错乱。
- 在节点里塞代码围栏或长句会破坏可读性——移除或压缩为短语。
`

// cheatExcalidraw 是给 LLM 的 excalidraw 骨架格式规格。
//
// 设计要点（吸收自 smart-excalidraw-next 与本仓 mermaid-to-excalidraw 调研）：
//   - 本项目链路是「LLM 产骨架 → 前端 convertToExcalidrawElements 补全 → 画布渲染」，
//     骨架只写语义字段；箭头几何由前端重算并吸附边缘，LLM 只负责 start.id/end.id。
//   - 边路由三规则（对侧进出/多边错开/流向统一）来自 next-ai-draw-io 七规则的骨架适配版。
const cheatExcalidraw = `
## Excalidraw 引擎规格（骨架格式 —— 前端用 convertToExcalidrawElements 转成完整元素）

### 1. 顶层结构与字段纪律
顶层固定：{"type":"excalidraw","elements":[...]}
每个元素只写语义字段，绝不写 seed / version / versionNonce / angle / points / startBinding / endBinding（前端自动补全）。

### 2. 生成前布局规划（坐标由你负责，先算后写）
- 坐标系左上 (0,0)；先分层再定坐标：同层节点 y 相同、x 方向间距 >= 60px；层与层 y 间距 >= 80px。
- 节点默认 width=160, height=60；文字短可缩到 120；同类节点尺寸一致，建立视觉节奏。
- 主流向统一（自上而下或从左到右），不要回绕。
- 全图元素控制在 40 个以内；更大的图如实告知用户建议拆分，不要缩水硬塞。

### 3. 元素语法
形状（rectangle / ellipse / diamond）：
  {"type":"rectangle","id":"n1","x":100,"y":40,"width":160,"height":60,"label":{"text":"步骤"},"backgroundColor":"#a5d8ff","strokeColor":"#1971c2"}
- 必填 type、id（全局唯一）、x、y；文字必须放 label.text，不要另立 text 元素盖在形状上。
- 可选：strokeWidth、strokeStyle(solid|dashed|dotted)、fillStyle、roundness({"type":3}=圆角)。
- label 可选 fontSize、textAlign、verticalAlign。
纯文本（标题用）：{"type":"text","x":100,"y":0,"text":"架构总览","fontSize":20}
箭头（绑定靠 id，几何交给前端）：
  {"type":"arrow","id":"e1","x":180,"y":110,"start":{"id":"n1"},"end":{"id":"n2"},"label":{"text":"是"}}
- 务必给齐 start.id 与 end.id 且引用已存在的形状 id；x/y/width/height 可粗略给或省略。
- endArrowhead 可选 arrow / bar / dot / triangle / none。
线（line）不支持绑定：{"type":"line","x":100,"y":200,"width":160,"height":0,"strokeStyle":"dashed"}

### 4. 边路由三规则
- 双向关系（A 调 B、B 回调 A）拆两条箭头，且分别从两形状的不同侧进出（靠上下错位的 y 实现）。
- 同一对节点的多条箭头必须错开，不得共线重叠；箭头标签互不遮盖。
- 布局阶段就为连线留通道：中间隔着其他形状的两个节点，优先重排层级，而不是让箭头穿过形状。

### 5. 语义配色字典（Excalidraw 官方调色板，语义与全局字典对齐）
| 角色 | backgroundColor | strokeColor |
|---|---|---|
| 核心流程/服务 | #a5d8ff | #1971c2 |
| 决策/判断 | #ffec99 | #f08c00 |
| 起止/成功 | #b2f2bb | #2f9e44 |
| 错误/告警 | #ffc9c9 | #e03131 |
| 外部系统/辅助 | #e9ecef | #495057 |
全图 2-4 种主色，同角色节点必须同色对。

### 6. Pitfalls 负面清单
- 箭头缺 start.id 或 end.id、或引用不存在的 id，会被前端丢弃或产生游离箭头——先声明形状再连线。
- 骨架里写 points / startBinding / endBinding / seed 会污染前端补全，绝对禁止。
- id 重复会让绑定错乱——n1/n2/e1/e2 顺序编号最稳。
- 分区背景矩形必须放在 elements 数组最前（先画在底层），且用浅色或不填色，避免盖住子节点。
- 坐标全部是画布绝对坐标，没有容器局部坐标概念（与 drawio 不同）。
- 长文字会溢出形状：加大 width 或用 \n 换行。

### 7. 反例 → 正解
- {"type":"arrow","startBinding":{"elementId":"n1"}}  → {"type":"arrow","start":{"id":"n1"},"end":{"id":"n2"}}
- 形状上盖一个独立 text 元素                          → 文字写进该形状的 label.text
- 20 个节点全部 #ffffff 白底                           → 按第 5 节字典按角色配色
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
