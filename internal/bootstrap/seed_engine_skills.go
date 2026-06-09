package bootstrap

import (
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// engineSkills 返回 per-引擎的引擎 skill 列表（target_type=draw）。
//
// 每个引擎 skill 的职责：教 Draw Agent「在该引擎里机械地正确作图」——
// 涵盖连线拐弯、线条/字体粗细、行间距、分组/子图语法 + 该引擎的完整能力 profile。
// 它与「画什么/风格/边界」（图范式，ADR 0014 §一）正交，不描述业务意图。
//
// Config 字段用 {"engine":"<name>"} 标识所服务的绘图引擎，便于 Draw agent
// 按 engine 名从 skills 表快速定位：target_type=draw AND config->>'engine'='<name>'。
// slug 约定：draw-engine-<engine-name>。
//
// TODO(diagram-paradigm S2): DiagramTemplate 将在此之上增加「画什么/风格/边界」层。
func engineSkills() []models.Skill {
	return []models.Skill{
		{
			Slug:          "draw-engine-mermaid",
			Name:          "Mermaid 引擎 Skill",
			Description:   "教 Draw Agent 如何在 Mermaid 引擎中机械地正确作图：图类型选型、节点/连线语法、分组、样式与常见禁忌。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        enginePromptMermaid,
			Config:        `{"engine":"mermaid"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "GitFork",
			Color:         "emerald",
		},
		{
			Slug:          "draw-engine-plantuml",
			Name:          "PlantUML 引擎 Skill",
			Description:   "教 Draw Agent 如何在 PlantUML 引擎中机械地正确作图：@start/@end 界定、泳道活动图、skinparam 样式、图类型选型。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        enginePromptPlantuml,
			Config:        `{"engine":"plantuml"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "Network",
			Color:         "amber",
		},
		{
			Slug:          "draw-engine-graphviz",
			Name:          "Graphviz 引擎 Skill",
			Description:   "教 Draw Agent 如何在 Graphviz DOT 语言中机械地正确作图：rankdir/rank、形状/颜色/线条、subgraph cluster、布局引擎选型。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        enginePromptGraphviz,
			Config:        `{"engine":"graphviz"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "Share2",
			Color:         "blue",
		},
		{
			Slug:          "draw-engine-d2",
			Name:          "D2 引擎 Skill",
			Description:   "教 Draw Agent 如何在 D2 引擎中机械地正确作图：基础声明、形状/样式/连线、容器（container）分组、方向与序列图。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        enginePromptD2,
			Config:        `{"engine":"d2"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "Box",
			Color:         "violet",
		},
		{
			Slug:          "draw-engine-markmap",
			Name:          "Markmap 引擎 Skill",
			Description:   "教 Draw Agent 如何用 Markmap 把普通 Markdown 渲染成可缩放思维导图：标题层级即主干、列表即分支、节点短文案与行内 Markdown。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        enginePromptMarkmap,
			Config:        `{"engine":"markmap"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "Workflow",
			Color:         "teal",
		},
		{
			Slug:          "draw-engine-excalidraw",
			Name:          "Excalidraw 引擎 Skill",
			Description:   "教 Draw Agent 如何在 Excalidraw 骨架格式中机械地正确作图：元素类型、坐标/尺寸规划、箭头 id 绑定、配色最佳实践。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        enginePromptExcalidraw,
			Config:        `{"engine":"excalidraw"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "PenTool",
			Color:         "purple",
		},
		{
			Slug:          "draw-engine-drawio",
			Name:          "Draw.io 引擎 Skill",
			Description:   "教 Draw Agent 如何在 Draw.io XML 格式中机械地正确作图：mxfile/mxGraphModel/mxCell 骨架、style 关键字、连线与子图。",
			Namespace:     models.SkillNamespaceDraw,
			Category:      models.SkillCategoryGeneration,
			TargetType:    models.SkillTargetDraw,
			ExecutionMode: models.SkillModeFreeform,
			AllowedTools:  "[]",
			Steps:         "[]",
			Prompt:        enginePromptDrawio,
			Config:        `{"engine":"drawio"}`,
			OutputFormat:  models.SkillOutputReport,
			Visibility:    models.SkillVisibilityPublic,
			Status:        models.SkillStatusActive,
			Icon:          "LayoutTemplate",
			Color:         "sky",
		},
	}
}

// ────────────────────────────────────────────────────────────────────────────
// 引擎 skill prompt 正文
//
// 起点：drawtools/prompts.go 各引擎 cheatsheet；充实以下机械细节：
//   - 连线拐弯方式
//   - 线条粗细 / 字体粗细
//   - 行间距 / 节点内文字换行
//   - 分组 / 子图语法（详细）
//   - 该引擎能力 profile 与力度（few-shot 语法范例）
//
// 注意：Go raw string 常量（backtick 界定）不允许在内容里直接放 backtick 字符，
// 因此行内代码和代码块通过字符串拼接（+ "```" +）处理。
// ────────────────────────────────────────────────────────────────────────────

// enginePromptMermaid 是 Mermaid 引擎的机械 how-to prompt。
var enginePromptMermaid = `# Mermaid 引擎机械 How-to（引擎 Skill）

## 一、图类型选型（首行决定，不可省略）

| 首行关键字 | 适用场景 |
|---|---|
| flowchart TD / LR / BT / RL | 流程、决策、架构 |
| sequenceDiagram | 时序、消息、调用链 |
| classDiagram | 类图、接口、继承 |
| stateDiagram-v2 | 状态机、状态转移 |
| erDiagram | 数据库 ER、表结构（含 MySQL/PG） |
| gantt | 甘特图（任务时序排期） |
| pie | 饼图（百分比分布） |
| mindmap | 思维导图 |
| timeline | 时间线 |
| quadrantChart | 四象限分析 |
| gitGraph | Git 分支图 |

描述数据库/表/外键/MySQL/PostgreSQL 必须用 erDiagram，禁止输出 SQL DDL。

## 二、节点形状与连线（flowchart）

### 节点形状示例

flowchart TD
  A[方框]
  B(圆角矩形)
  C{菱形判断}
  D((圆形))
  E[[子流程框]]
  F[(数据库圆柱)]

### 连线类型
- --> 有向箭头
- --- 无向连线
- -->|标签| 带标签箭头
- -.-> 虚线箭头
- ==> 粗箭头
- --o 圆头连线
- --x 叉头连线
- <--> 双向箭头

### 连线拐弯
Mermaid flowchart 自动路由，不支持手动指定拐弯点。
控制布局走向：TD（从上到下）/ LR（从左到右）/ BT（从下到上）/ RL（从右到左）。
复杂图用子图分层，让自动路由在子图内部走直线。

### 线条粗细（linkStyle）
通过 linkStyle 控制（按声明顺序的连线索引）：
  linkStyle 0 stroke-width:3px,stroke:red
  linkStyle 1,2 stroke:#aaa,stroke-width:1px

### 字体粗细与节点样式（classDef）
  classDef highlight fill:#f9f,stroke:#333,stroke-width:2px,font-weight:bold
  classDef warning fill:#ff9,stroke:#c90,color:#333
  class A,B highlight
  class C warning

## 三、分组与子图（subgraph）

subgraph 内可用 direction 单独设置布局方向，支持嵌套（三层以内为宜）。

完整示例：

` + "```" + `mermaid
flowchart TD
  subgraph 前端["前端层"]
    direction LR
    UI[用户界面] --> SPA[单页应用]
  end
  subgraph 后端["后端层"]
    API[REST API] --> DB[(数据库)]
  end
  SPA --> API
` + "```" + `

## 四、erDiagram（数据库 ER）

### 关系符号（竖线代替 Markdown 转义）
- 一对一：||--||
- 一对多（右侧零或多）：||--o{
- 一对多（右侧一或多）：||--|{
- 多对多：}o--o{

### 完整示例

` + "```" + `mermaid
erDiagram
    USER ||--o{ ORDER : "下单"
    ORDER ||--|{ ORDER_ITEM : "包含"
    PRODUCT ||--o{ ORDER_ITEM : "对应"

    USER {
        int    id          PK
        string name
        string email
        string phone       "可空"
        datetime created_at
    }
    ORDER {
        int     id         PK
        int     user_id    FK
        decimal total
        string  status     "pending|paid|shipped"
    }
    ORDER_ITEM {
        int id             PK
        int order_id       FK
        int product_id     FK
        int quantity
    }
    PRODUCT {
        int    id          PK
        string name
        decimal price
    }
` + "```" + `

## 五、sequenceDiagram（时序图）

连线符号：->> 实线实心箭头，-->> 虚线返回。
Note over A,B: 注释可跨多个参与者。
activate/deactivate 控制生命线激活框。

完整示例：

` + "```" + `mermaid
sequenceDiagram
    autonumber
    participant C as 客户端
    participant S as 服务端
    participant DB as 数据库

    C->>S: POST /login {username,password}
    S->>DB: SELECT * FROM users WHERE username=?
    DB-->>S: User row
    Note over S: 校验密码 hash
    alt 密码正确
        S-->>C: 200 {token}
    else 密码错误
        S-->>C: 401 Unauthorized
    end
    loop 每 5 分钟
        S->>S: 清理过期 session
    end
` + "```" + `

## 六、禁止事项
- 禁止 CREATE TABLE / ALTER TABLE / DROP TABLE / INSERT INTO 等 SQL DDL
- 禁止用非 mermaid fence（如 sql / json 等其他语言围栏）
- 禁止在 mermaid 围栏内嵌套另一层围栏
- 禁止省略图类型首行（如只写节点而无 flowchart TD 头部）
`

// enginePromptPlantuml 是 PlantUML 引擎的机械 how-to prompt。
var enginePromptPlantuml = `# PlantUML 引擎机械 How-to（引擎 Skill）

## 一、文档边界（必填）

每段 PlantUML 必须以 @startXXX 开始、@endXXX 结束：
- @startuml / @enduml       通用 UML（时序、类、组件、用例、对象）
- @startactivity / @endactivity
- @startmindmap / @endmindmap
- @startwbs / @endwbs       工作分解结构
- @startgantt / @endgantt
- @startjson / @endjson     JSON 可视化
- @startyaml / @endyaml

## 二、图类型与内部语法

### 时序图示例

` + "```" + `plantuml
@startuml
skinparam monochrome true
skinparam defaultFontSize 13
skinparam sequenceArrowThickness 2

actor       User       as U
participant "Web 前端" as FE
participant "API 服务" as API
database    "PostgreSQL" as DB

U   -> FE   : 点击登录
FE  -> API  : POST /auth/login
activate API
API -> DB   : SELECT user
DB  --> API : user row
deactivate DB

alt 认证成功
    API --> FE : 200 {token}
    FE --> U   : 跳转首页
else 认证失败
    API --> FE : 401
    FE --> U   : 显示错误
end
@enduml
` + "```" + `

### 活动图（泳道）示例

` + "```" + `plantuml
@startactivity
skinparam ActivityBorderColor #555
|#AntiqueWhite|用户|
start
:填写表单;
|#LightCyan|系统|
:校验输入;
if (合法?) then (是)
  :保存记录;
  :发送邮件;
else (否)
  :返回错误;
endif
stop
@endactivity
` + "```" + `

### 类图示例

` + "```" + `plantuml
@startuml
skinparam ClassBorderColor #3A3
skinparam ClassFontSize 13

abstract class Animal {
    + name : String
    + age  : int
    # {abstract} speak() : void
}
class Dog extends Animal {
    + breed : String
    + speak() : void
}
@enduml
` + "```" + `

## 三、线条粗细 / 字体粗细 / 行间距（skinparam）

关键参数：
- skinparam defaultFontSize 13          全局字体大小
- skinparam defaultFontStyle bold       全局字体加粗（normal/bold/italic）
- skinparam ArrowThickness 2            连线粗细（像素）
- skinparam ArrowColor #444             连线颜色
- skinparam Padding 10                  节点内边距（影响行间距感知）
- skinparam ParticipantPadding 20       时序图参与者间距
- skinparam RankSep 60                  层级间距（相当于行间距）

主题：!theme cerulean 或 !theme cerulean-outline

## 四、连线拐弯与方向

PlantUML 默认自动路由；影响方式：
- --> 虚线，-> 实线
- -up-> -down-> -left-> -right-> 强制方向
- skinparam linetype ortho   正交（直角）连线
- skinparam linetype polyline 折线（多段）
- left to right direction    调整整体布局为从左到右

## 五、分组与分包

### 时序图分组

` + "```" + `plantuml
group 认证流程
    A -> B : step 1
    B -> C : step 2
end
box "外部系统" #LightYellow
    participant PayGateway
end box
` + "```" + `

### 包/命名空间

` + "```" + `plantuml
package "业务层" {
    class OrderService
    class UserService
}
namespace infra {
    class DBAdapter
}
` + "```" + `

## 六、能力边界
- PlantUML 需服务端渲染（Java），不能在纯前端运行
- 复杂时序图超过 30 个交互时，自动布局可能拥挤，建议拆分
- 不支持任意自定义布局坐标（与 excalidraw/drawio 不同）
- @startjson 可视化不支持超深嵌套（> 6 层）
`

// enginePromptGraphviz 是 Graphviz DOT 引擎的机械 how-to prompt。
var enginePromptGraphviz = `# Graphviz DOT 引擎机械 How-to（引擎 Skill）

## 一、图类型声明

- digraph G { ... }   有向图（最常用）
- graph G  { ... }    无向图
- subgraph cluster_x  子图分组（名称必须以 cluster_ 开头才会绘框）

## 二、布局方向

在图级别设置（影响整体走向）：
  rankdir = LR;    LR=从左到右, TB=从上到下（默认）, BT, RL

布局引擎通过渲染命令选择：dot（层级）/ neato（力导向）/ circo（环形）/ fdp / sfdp / twopi。

## 三、节点形状与样式

### 常用 shape 值
- box（矩形，默认）/ ellipse（椭圆）/ diamond（菱形）/ cylinder（数据库）
- folder / record / Mrecord（圆角 record）/ none / plaintext

### 节点样式示例（含字体/线条粗细）

` + "```" + `dot
digraph G {
    node [shape=box, style="rounded,filled", fontname="Helvetica",
          fontsize=13, penwidth=1.5, fillcolor="#E8F5E9", color="#388E3C"]

    A [label="服务 A", fontsize=14, fontcolor="white",
       fillcolor="#1565C0", penwidth=2]
    B [label="服务 B\n副本", shape=ellipse]
    DB [label="PostgreSQL", shape=cylinder, fillcolor="#FFF3E0"]
}
` + "```" + `

- penwidth：节点边框粗细（默认 1.0）
- fontsize：字体大小（影响行间距感知）
- 多行文字：label="行一\n行二"

## 四、连线（边）样式与拐弯

### 连线类型

` + "```" + `dot
A -> B [label="调用", style=solid, arrowhead=normal, penwidth=1.5]
A -> C [label="虚线", style=dashed, arrowhead=open, color="#999"]
A -> D [label="粗线", style=solid, arrowhead=diamond, penwidth=3.0]
A -- B [dir=none]   // 无向边
A -> B [dir=both]   // 双向箭头
` + "```" + `

### 图级连线控制（含拐弯方式）

` + "```" + `dot
digraph G {
    splines = ortho;    // 所有边直角拐弯（ortho/curved/polyline/line/none）
    nodesep = 0.8;      // 同级节点水平间距（英寸）
    ranksep = 0.6;      // 层级间距（英寸，即"行间距"）
    edge [fontsize=11, color="#555"]
}
` + "```" + `

## 五、分组（subgraph cluster）

### 带框分组示例

` + "```" + `dot
digraph G {
    rankdir = LR;

    subgraph cluster_frontend {
        label = "前端层";
        style = filled;
        fillcolor = "#E3F2FD";
        color = "#1E88E5";
        fontsize = 14;
        fontcolor = "#1E88E5";
        UI -> SPA;
    }

    subgraph cluster_backend {
        label = "后端层";
        style = filled;
        fillcolor = "#F3E5F5";
        color = "#7B1FA2";
        API -> DB;
    }

    SPA -> API;   // 跨 cluster 连线（在外层声明）
}
` + "```" + `

### rank 强制对齐（同一水平层）

  { rank=same; A; B; C; }   A、B、C 强制同层
  { rank=min;  Entry; }     置顶
  { rank=max;  Exit; }      置底

## 六、record 节点（结构体/表格）

  node [shape=record]
  User [label="{User | id: int\\lname: string\\lemail: string\\l}"]

  其中：\\l = 左对齐换行；\\r = 右对齐；\\n = 居中换行。
  花括号内 | 分隔字段，嵌套花括号翻转方向（横/竖）。

## 七、能力边界
- 擅长层级结构、依赖图、调用图；不适合精确像素定位
- cluster 嵌套超过 3 层时布局可能不规整
- penwidth 和 ranksep 是控制视觉密度的核心参数
`

// enginePromptD2 是 D2 引擎的机械 how-to prompt。
var enginePromptD2 = `# D2 引擎机械 How-to（引擎 Skill）

## 一、基础语法

D2 语法极简，不需要顶层声明关键字：

` + "```" + `d2
// 节点声明
A
B: 服务 B          // 带显示标签

// 连线
A -> B
A -> B: 调用       // 带标签
A <- B: 返回       // 反向
A <-> B: 双向
A -- B             // 无向

// 链式连线
A -> B -> C -> D
` + "```" + `

## 二、节点形状（shape 关键字）

` + "```" + `d2
DB: 数据库 { shape: cylinder }
Cache: 缓存 { shape: hexagon }
Queue: 队列 { shape: queue }
Pkg: 包 { shape: package }
Page: 文档 { shape: page }
Para: 平行四边形 { shape: parallelogram }
Cloud: 云 { shape: cloud }
Oval: 椭圆 { shape: oval }
Circle: 圆 { shape: circle }
Diamond: 判断 { shape: diamond }
// 不声明 shape 时默认矩形
` + "```" + `

## 三、样式（style 块）

### 节点样式

` + "```" + `d2
A: 服务 A {
    style: {
        fill: "#E3F2FD"
        stroke: "#1E88E5"
        stroke-width: 2
        font-size: 14
        font-color: "#1A237E"
        bold: true
        italic: false
        border-radius: 8
        shadow: true
        multiple: true
    }
}
` + "```" + `

### 连线样式

` + "```" + `d2
A -> B: 调用 {
    style: {
        stroke: "#E53935"
        stroke-width: 2
        stroke-dash: 5
        filled: true
        font-size: 11
        bold: false
    }
}
` + "```" + `

### 连线拐弯方式

D2 默认使用 curved（弧线）路由，可在图级别切换方向影响路由：

` + "```" + `d2
direction: right    // 整体方向：up/down/left/right
` + "```" + `

## 四、容器（Container / 分组子图）

D2 用花括号嵌套表示容器，无需特殊前缀：

` + "```" + `d2
前端层: {
    UI: 用户界面
    SPA: 单页应用
    UI -> SPA
    style: {
        fill: "#E8F5E9"
        stroke: "#388E3C"
    }
}

后端层: {
    API: REST 接口
    DB: 数据库 { shape: cylinder }
    API -> DB
}

// 跨容器连线用 . 路径
前端层.SPA -> 后端层.API: HTTP 请求
` + "```" + `

## 五、序列图

` + "```" + `d2
shape: sequence_diagram

浏览器 -> 网关: GET /api/data
网关 -> 缓存: HGET key
缓存 -> 网关: miss
网关 -> 数据库: SELECT ...
数据库 -> 网关: rows
网关 -> 浏览器: 200 JSON
` + "```" + `

## 六、行间距 / 布局间距

D2 目前无直接的 ranksep/nodesep 参数（引擎控制）。
可通过增加中间占位节点（点形状）或减少 label 文字长度来调整视觉间距。

## 七、能力边界
- D2 适合：架构图、依赖图、序列图、容器拓扑
- D2 不适合：高精度 ER 图（mermaid erDiagram 更专业）、手绘风格
- 容器嵌套 > 4 层时自动布局较慢，建议拆分
- 序列图不支持 alt/opt/loop 分支框，需用注释文本代替
`

// enginePromptExcalidraw 是 Excalidraw 引擎的机械 how-to prompt。
var enginePromptExcalidraw = `# Excalidraw 引擎机械 How-to（引擎 Skill）

## 一、骨架格式（本项目链路）

本项目 Excalidraw 链路：LLM 产骨架 JSON -> 前端 convertToExcalidrawElements 补全 -> 画布渲染。
LLM 只需输出语义字段，运行时字段（seed/version/versionNonce/angle/points）由前端自动补全。

顶层固定结构：{"type":"excalidraw","elements":[...]}

## 二、元素类型与字段

### 矩形 / 椭圆 / 菱形

` + "```" + `json
{
    "type": "rectangle",
    "id": "n1",
    "x": 100, "y": 40,
    "width": 160, "height": 60,
    "label": {"text": "服务 A"},
    "backgroundColor": "#b2f2bb",
    "strokeColor": "#2f9e44",
    "strokeWidth": 2,
    "strokeStyle": "solid",
    "fillStyle": "solid",
    "roundness": {"type": 3}
}
` + "```" + `

type 可选值：rectangle / ellipse / diamond
strokeStyle：solid / dashed / dotted
fillStyle：hachure / cross-hatch / solid / zigzag / dots
roundness：null=直角，{"type":3}=弧角

### 纯文本

` + "```" + `json
{
    "type": "text",
    "x": 200, "y": 20,
    "text": "架构总览",
    "fontSize": 20,
    "fontFamily": 1,
    "textAlign": "center"
}
` + "```" + `

fontFamily：1=手写体(Virgil), 2=等宽(Cascadia), 3=无衬线(Helvetica)

### 箭头（关键：用 start.id / end.id 绑定）

` + "```" + `json
{
    "type": "arrow",
    "id": "e1",
    "x": 180, "y": 110,
    "start": {"id": "n1"},
    "end":   {"id": "n2"},
    "label": {"text": "调用"},
    "strokeColor": "#1971c2",
    "strokeWidth": 2,
    "endArrowhead": "arrow",
    "startArrowhead": "none"
}
` + "```" + `

务必给 start.id 与 end.id，前端按两节点的相对位置自动吸附边缘中心重算几何。
箭头的 x/y/width/height 可以粗略给甚至省略。
endArrowhead 可选：arrow / bar / dot / triangle / none

## 三、label 字段（节点文字）

形状元素通过 label 子对象放文字，不要把文字写在单独的 text 元素上再覆盖节点：

` + "```" + `json
"label": {
    "text": "数据库\n副本",
    "fontSize": 13,
    "strokeColor": "#1a1a1a",
    "textAlign": "center",
    "verticalAlign": "middle"
}
` + "```" + `

## 四、坐标规划与间距（字体/行间距控制）

Excalidraw 坐标系：左上 (0,0)，右下增大。

布局最佳实践：
- 同层节点 y 坐标相同；节点间 x 方向间距 >= 60px（避免重叠）
- 垂直层级间距 >= 80px（控制"行间距"）
- 节点默认 width=160, height=60；文字短时可缩小 width=120
- 全图用 2-4 种主色（backgroundColor + strokeColor 配对）

配色推荐（Excalidraw 官方调色板）：

| 用途 | backgroundColor | strokeColor |
|---|---|---|
| 主流程 | #b2f2bb | #2f9e44 |
| 决策/告警 | #ffec99 | #e67700 |
| 数据库/存储 | #a5d8ff | #1971c2 |
| 外部系统 | #e9ecef | #495057 |
| 强调 | #ffa8a8 | #c92a2a |

## 五、能力边界
- Excalidraw 骨架优势：手绘风格、灵活布局、适合草图和说明图
- 不适合：精确 ER 图（mermaid 更专业）、极复杂层级图（graphviz 更强）
- label 长文字超过 width 时会溢出，需手动增加 width 或用 \n 换行
- 不支持子图分组（无 cluster 概念），分区靠背景矩形
- 连线数超过 30 条时坐标规划难度大，建议拆分为多张图
`

// enginePromptDrawio 是 Draw.io (drawio) 引擎的机械 how-to prompt。
var enginePromptDrawio = `# Draw.io (drawio) 引擎机械 How-to（引擎 Skill）

## 一、最小骨架（必须完整）

` + "```" + `xml
<mxfile>
  <diagram id="d1" name="Page-1">
    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="10">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <!-- 所有内容节点 parent="1"，连线也 parent="1" -->
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
` + "```" + `

id="0" 和 id="1" 是固定根节点，必须存在。所有内容 mxCell 的 parent="1"（或子容器 id）。

## 二、节点（vertex）

### 基础节点

` + "```" + `xml
<mxCell id="2" parent="1" vertex="1" value="服务 A"
    style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;
           fontStyle=1;fontSize=13;">
    <mxGeometry x="80" y="80" width="160" height="60" as="geometry"/>
</mxCell>
` + "```" + `

### style 关键属性

| 属性 | 说明 | 示例值 |
|---|---|---|
| rounded | 圆角 | 0=直角，1=圆角 |
| fillColor | 填充色 | #dae8fc |
| strokeColor | 边框色 | #6c8ebf |
| fontColor | 字体颜色 | #000000 |
| fontSize | 字体大小 | 13 |
| fontStyle | 字体样式 | 0=普通，1=粗体，2=斜体，3=粗斜，4=下划线 |
| strokeWidth | 边框/连线粗细 | 2 |
| dashed | 虚线边框 | 1（是）/ 0（否） |
| whiteSpace | 文字换行 | wrap（推荐）/ nowrap |
| align | 水平对齐 | left / center / right |
| verticalAlign | 垂直对齐 | top / middle / bottom |

### 常用形状
- rounded=1                     矩形圆角
- shape=cylinder                数据库圆柱
- shape=hexagon                 六边形
- shape=rhombus                 菱形（判断）
- shape=cloud                   云形

## 三、连线（edge）与拐弯控制

### 基础连线

` + "```" + `xml
<mxCell id="10" parent="1" edge="1" source="2" target="3" value="调用"
    style="edgeStyle=orthogonalEdgeStyle;rounded=0;
           strokeColor=#333;strokeWidth=2;fontSize=11;
           exitX=1;exitY=0.5;exitDx=0;exitDy=0;
           entryX=0;entryY=0.5;entryDx=0;entryDy=0;">
    <mxGeometry relative="1" as="geometry"/>
</mxCell>
` + "```" + `

### 拐弯方式（edgeStyle）

| edgeStyle 值 | 效果 |
|---|---|
| orthogonalEdgeStyle | 正交（直角拐弯，最常用） |
| elbowEdgeStyle | 肘形（一个拐角） |
| entityRelationEdgeStyle | ER 关系线 |
| straight / none | 直线（不拐弯） |
| curved=1（追加到 style）| 弧线 |

### 连接点方向（exit/entry）
- exitX=1;exitY=0.5    从源节点右侧中心出
- entryX=0;entryY=0.5  从目标节点左侧中心进
- exitX=0.5;exitY=1    从源节点底部中心出
- entryX=0.5;entryY=0  从目标节点顶部中心进

## 四、分组（子容器）

### 容器节点

` + "```" + `xml
<mxCell id="20" parent="1" vertex="1" value="前端层"
    style="swimlane;fillColor=#f5f5f5;strokeColor=#666666;
           fontStyle=1;fontSize=14;startSize=30;">
    <mxGeometry x="40" y="40" width="280" height="200" as="geometry"/>
</mxCell>
<!-- 子节点：parent 指向容器 id -->
<mxCell id="21" parent="20" vertex="1" value="UI 组件"
    style="rounded=1;fillColor=#fff9c4;strokeColor=#d6b656;">
    <mxGeometry x="20" y="50" width="120" height="50" as="geometry"/>
</mxCell>
` + "```" + `

嵌套容器时子节点坐标相对于父容器（不是绝对坐标）。

## 五、字体/线条粗细与行间距

- 字体粗体：fontStyle=1；粗+斜：fontStyle=3
- 字体大小：fontSize=14（影响文字密度感知）
- 节点高度：height 值影响文字行间距；多行文字时 height >= 行数 x 20
- 连线粗细：style 中 strokeWidth=2
- 多行文字：value 属性中用 HTML，如 value="&lt;b&gt;标题&lt;/b&gt;&lt;br/&gt;副标题"（需 html=1）

## 六、能力边界
- Draw.io XML 适合：详细架构图、流程图、带品牌图标的云架构
- 文件通常较大（XML verbose），超过 80 个节点时生成质量下降
- 坐标必须精确规划（无自动布局），建议先规划层级再填坐标
- AWS/Azure 图标需引用 mxgraph.aws4.*/mxgraph.azure.* shape library
`

// enginePromptMarkmap 是 Markmap 引擎的机械 how-to prompt。
//
// Markmap 与其它引擎不同：输入是普通 Markdown（不是专用 DSL），
// 由标题层级 + 列表缩进构成放射状思维导图，因此机械要点集中在
// 「层级映射」「节点文案精简」「行内 Markdown 边界」。
var enginePromptMarkmap = `# Markmap 引擎机械 How-to（引擎 Skill）

## 一、输入即 Markdown（无专用 DSL）

Markmap 把一段**普通 Markdown** 渲染成可缩放的放射状思维导图。
不需要任何起始关键字或围栏声明，直接写 Markdown 标题与列表即可。

## 二、层级映射（核心机械规则）

| Markdown 元素 | 思维导图角色 |
|---|---|
| 一级标题 #        | 中心根节点（**有且仅有一个**） |
| ## / ### / ####   | 主干分支，逐级向外展开 |
| 列表项 - / * / 数字. | 叶子分支 |
| 列表缩进（2 空格/层） | 父子层级嵌套 |

规则要点：
- **必须有且只有一个 #（中心主题）**；多个一级标题会产生多个互不相连的图。
- 标题层级要连续，不要从 # 直接跳到 ###（中间断层会让层级错乱）。
- 同层分支用同级标题或同缩进列表，保持结构对称、可读。

## 三、节点文案

- 每个节点文字**尽量短**（一个短语 / 几个词），思维导图靠精炼取胜。
- 不要在节点里写整段解释、不要写代码 fence、不要写图本身之外的说明文字。
- 支持行内 Markdown：**粗体**、` + "`行内代码`" + `、[链接](url)、*斜体*。
- 不支持块级元素（表格、代码块、引用块）作为节点——它们不会形成分支。

## 四、完整示例

` + "```" + `markmap
# 系统架构
## 前端
- 单页应用
- 状态管理
  - store
  - selector
## 后端
- **REST API**
- 鉴权
  - JWT
  - RBAC
## 数据层
- PostgreSQL
- Redis 缓存
` + "```" + `

## 五、能力边界
- Markmap 擅长：知识结构、大纲、脑图、目录树、分类体系。
- 不适合：流程/时序/状态机（用 mermaid）、精确架构拓扑（用 d2/graphviz）、像素级布局（用 excalidraw/drawio）。
- 不支持节点间的横向连线（只有树状父子关系，无任意连边）。
- 不支持自定义节点形状/颜色样式（渲染风格由 markmap 主题统一控制）。
`
