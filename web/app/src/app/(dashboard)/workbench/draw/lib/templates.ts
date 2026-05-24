import type { RegisteredEngineId } from './engines/registry'

/**
 * 20+ 图表类型模板。每条模板是「适用引擎 + 起始代码」组合。
 *
 * 设计：参考 smart-draw 的 CHART_TYPE_LABELS（23 个类型），但 smart-draw 只把类型当
 * AI prompt tag 用，没有可点击注入的代码模板。我们给每个类型挑最自然的引擎 + 写一小段
 * 起始代码，用户点 → 直接看到图、再 AI 改 / 手工编辑。
 *
 * 分类与 smart-draw 一致：流程/UML/数据建模/项目管理/业务分析/架构/其他。
 */

export type TemplateCategory =
    | '流程类'
    | 'UML'
    | '数据建模'
    | '项目管理'
    | '业务分析'
    | '架构'
    | '其他'

export interface DiagramTemplate {
    id: string
    name: string
    category: TemplateCategory
    engine: RegisteredEngineId
    description: string
    code: string
}

export const TEMPLATES: DiagramTemplate[] = [
    // ── 流程类 ─────────────────────────────────────────────────
    {
        id: 'flowchart',
        name: '流程图',
        category: '流程类',
        engine: 'mermaid',
        description: '判断 / 步骤 / 分支的标准流程',
        code: `flowchart TD
    Start([开始]) --> Input[输入数据]
    Input --> Validate{校验通过?}
    Validate -->|是| Process[执行处理]
    Validate -->|否| Error[报错]
    Process --> Save[(写入数据库)]
    Save --> End([完成])
    Error --> End
`,
    },
    {
        id: 'swimlane',
        name: '泳道图',
        category: '流程类',
        engine: 'plantuml',
        description: '按角色 / 系统泳道展示流程',
        code: `@startuml
|用户|
start
:提交订单;
|前端|
:校验表单;
|后端|
:写入订单;
:扣减库存;
|数据库|
:保存交易;
|后端|
:返回结果;
|前端|
:展示成功页;
stop
@enduml
`,
    },
    {
        id: 'activity',
        name: '活动图',
        category: '流程类',
        engine: 'plantuml',
        description: 'UML 活动图（条件 + 并行）',
        code: `@startuml
start
:接收请求;
if (已登录?) then (是)
  :查询数据;
  fork
    :渲染主视图;
  fork again
    :加载侧边栏;
  end fork
else (否)
  :跳转登录;
endif
stop
@enduml
`,
    },
    {
        id: 'dataflow',
        name: '数据流图',
        category: '流程类',
        engine: 'graphviz',
        description: '系统内数据流转关系',
        code: `digraph DataFlow {
    rankdir=LR
    node [shape=box]
    Client [label="客户端"]
    Gateway [label="API 网关", shape=cds]
    Service [label="业务服务"]
    DB [label="数据库", shape=cylinder]
    Cache [label="缓存", shape=cylinder]

    Client -> Gateway -> Service
    Service -> Cache [label="读"]
    Service -> DB [label="写"]
    Cache -> Service [label="命中"]
}
`,
    },

    // ── UML ─────────────────────────────────────────────────────
    {
        id: 'class',
        name: 'UML 类图',
        category: 'UML',
        engine: 'mermaid',
        description: '类继承 + 关联',
        code: `classDiagram
    class Animal {
        +String name
        +int age
        +move()
    }
    class Dog {
        +String breed
        +bark()
    }
    class Cat {
        +bool indoor
        +meow()
    }
    Animal <|-- Dog
    Animal <|-- Cat
`,
    },
    {
        id: 'sequence',
        name: '时序图',
        category: 'UML',
        engine: 'plantuml',
        description: '组件间消息交互',
        code: `@startuml
actor 用户 as U
participant 浏览器 as B
participant 服务端 as S
database 数据库 as D

U -> B: 点击下单
B -> S: POST /order
S -> D: INSERT order
D --> S: id=1234
S --> B: 200 {id:1234}
B --> U: 显示成功
@enduml
`,
    },
    {
        id: 'state',
        name: '状态机',
        category: 'UML',
        engine: 'mermaid',
        description: '状态 + 转移条件',
        code: `stateDiagram-v2
    [*] --> 待支付
    待支付 --> 已支付: 支付成功
    待支付 --> 已取消: 超时 / 用户取消
    已支付 --> 已发货: 商家发货
    已发货 --> 已完成: 用户确认
    已完成 --> [*]
    已取消 --> [*]
`,
    },
    {
        id: 'usecase',
        name: '用例图',
        category: 'UML',
        engine: 'plantuml',
        description: 'Actor + Use Case',
        code: `@startuml
left to right direction
actor 顾客 as C
actor 管理员 as A

rectangle 在线商城 {
    C -- (浏览商品)
    C -- (下单)
    C -- (支付)
    A -- (管理商品)
    A -- (查看订单)
    (支付) ..> (验证库存) : include
}
@enduml
`,
    },
    {
        id: 'component',
        name: '组件图',
        category: 'UML',
        engine: 'plantuml',
        description: '系统组件依赖',
        code: `@startuml
package "前端" {
    [Web App]
    [Mobile App]
}
package "后端" {
    [API Gateway]
    [User Service]
    [Order Service]
}
database "Postgres"
queue "Kafka"

[Web App] --> [API Gateway]
[Mobile App] --> [API Gateway]
[API Gateway] --> [User Service]
[API Gateway] --> [Order Service]
[Order Service] --> [Postgres]
[Order Service] --> [Kafka]
@enduml
`,
    },

    // ── 数据建模 ─────────────────────────────────────────────
    {
        id: 'er',
        name: 'ER 图',
        category: '数据建模',
        engine: 'mermaid',
        description: '实体关系图',
        code: `erDiagram
    USER ||--o{ ORDER : "下单"
    ORDER ||--|{ ORDER_ITEM : "包含"
    PRODUCT ||--o{ ORDER_ITEM : "被订购"

    USER {
        int id PK
        string name
        string email UK
    }
    ORDER {
        int id PK
        int user_id FK
        decimal total
        datetime created_at
    }
    ORDER_ITEM {
        int order_id FK
        int product_id FK
        int quantity
    }
    PRODUCT {
        int id PK
        string name
        decimal price
    }
`,
    },

    // ── 项目管理 ─────────────────────────────────────────────
    {
        id: 'gantt',
        name: '甘特图',
        category: '项目管理',
        engine: 'mermaid',
        description: '任务时间线',
        code: `gantt
    title 项目计划
    dateFormat YYYY-MM-DD
    section 需求
    需求调研 :a1, 2026-01-01, 7d
    需求评审 :a2, after a1, 3d
    section 设计
    架构设计 :b1, after a2, 5d
    UI 设计 :b2, after a2, 7d
    section 开发
    后端开发 :c1, after b1, 14d
    前端开发 :c2, after b2, 14d
    section 测试
    集成测试 :d1, after c1, 5d
    上线 :milestone, after d1
`,
    },
    {
        id: 'mindmap',
        name: '思维导图',
        category: '项目管理',
        engine: 'mermaid',
        description: '中心放射状结构',
        code: `mindmap
  root((Code Scalpel))
    分析
      代码图谱
      调用链
    创作
      文档
      Draw
    自动化
      Agent
      MCP
    部署
      Docker
      K8s
`,
    },
    {
        id: 'markmap',
        name: '思维导图（markmap）',
        category: '项目管理',
        engine: 'markmap',
        description: 'Markdown 驱动的可缩放思维导图',
        code: `# 产品规划

## 需求
- 用户调研
- 竞品分析
- 需求评审

## 设计
- 信息架构
- 交互原型
  - 高保真稿
  - 可用性测试

## 研发
- 后端 API
- 前端实现
- 联调

## 上线
- 灰度发布
- 监控告警
- 复盘
`,
    },
    {
        id: 'timeline',
        name: '时间线',
        category: '项目管理',
        engine: 'mermaid',
        description: '事件时间轴',
        code: `timeline
    title 产品里程碑
    2024 Q1 : 项目立项
            : MVP 原型
    2024 Q4 : 内测版本
    2025 Q2 : 公开发布
    2026 Q1 : V2 大版本
            : 6 引擎绘图模块
`,
    },

    // ── 业务分析 ─────────────────────────────────────────────
    {
        id: 'swot',
        name: 'SWOT 矩阵',
        category: '业务分析',
        engine: 'graphviz',
        description: '优 / 劣 / 机 / 威四象限',
        code: `digraph SWOT {
    rankdir=TB
    node [shape=plaintext]

    matrix [label=<
        <TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="10">
            <TR>
                <TD BGCOLOR="#d5e8d4"><B>Strengths</B><BR/>优势</TD>
                <TD BGCOLOR="#fff2cc"><B>Weaknesses</B><BR/>劣势</TD>
            </TR>
            <TR>
                <TD BGCOLOR="#dae8fc"><B>Opportunities</B><BR/>机会</TD>
                <TD BGCOLOR="#f8cecc"><B>Threats</B><BR/>威胁</TD>
            </TR>
        </TABLE>
    >];
}
`,
    },
    {
        id: 'fishbone',
        name: '鱼骨图',
        category: '业务分析',
        engine: 'graphviz',
        description: '问题 → 根因分类',
        code: `digraph Fishbone {
    rankdir=LR
    node [shape=box]

    Problem [shape=ellipse, label="性能问题", style=filled, fillcolor="#f8cecc"]
    People [label="人员"]
    Process [label="流程"]
    Tech [label="技术"]
    Env [label="环境"]

    People -> Problem
    Process -> Problem
    Tech -> Problem
    Env -> Problem

    "技能不足" -> People
    "缺培训" -> People
    "审批慢" -> Process
    "返工多" -> Process
    "技术债" -> Tech
    "选型不当" -> Tech
    "网络抖动" -> Env
    "硬件老旧" -> Env
}
`,
    },
    {
        id: 'matrix',
        name: '决策矩阵',
        category: '业务分析',
        engine: 'graphviz',
        description: '紧急 vs 重要',
        code: `digraph Matrix {
    rankdir=TB
    node [shape=plaintext]
    matrix [label=<
        <TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="20">
            <TR>
                <TD></TD>
                <TD><B>不紧急</B></TD>
                <TD><B>紧急</B></TD>
            </TR>
            <TR>
                <TD><B>重要</B></TD>
                <TD BGCOLOR="#dae8fc">II 计划<BR/>战略 / 长期</TD>
                <TD BGCOLOR="#d5e8d4">I 立刻做<BR/>危机 / 截止</TD>
            </TR>
            <TR>
                <TD><B>不重要</B></TD>
                <TD BGCOLOR="#fff2cc">IV 放弃<BR/>娱乐 / 琐事</TD>
                <TD BGCOLOR="#f8cecc">III 委托<BR/>打断 / 杂事</TD>
            </TR>
        </TABLE>
    >];
}
`,
    },

    // ── 架构 ──────────────────────────────────────────────────
    {
        id: 'c4',
        name: 'C4 容器图',
        category: '架构',
        engine: 'plantuml',
        description: '系统容器 + 角色',
        code: `@startuml
!include https://raw.githubusercontent.com/plantuml-stdlib/C4-PlantUML/master/C4_Container.puml

Person(user, "用户", "终端用户")
System_Boundary(c1, "在线商城") {
    Container(web, "Web App", "React", "用户界面")
    Container(api, "API", "Go", "REST 接口")
    ContainerDb(db, "数据库", "PostgreSQL", "订单与用户")
}
System_Ext(payment, "支付网关", "Stripe")

Rel(user, web, "使用", "HTTPS")
Rel(web, api, "调用", "JSON/HTTPS")
Rel(api, db, "读写", "SQL")
Rel(api, payment, "扣款", "HTTPS")
@enduml
`,
    },
    {
        id: 'microservice',
        name: '微服务架构',
        category: '架构',
        engine: 'd2',
        description: '服务 + 依赖',
        code: `# 微服务架构
gateway: API Gateway {shape: cloud}
auth: 认证服务
user: 用户服务
order: 订单服务
payment: 支付服务
db1: PostgreSQL {shape: cylinder}
db2: Redis {shape: cylinder}
mq: Kafka {shape: queue}

gateway -> auth: 鉴权
gateway -> user
gateway -> order
order -> payment
order -> mq: 异步通知
user -> db1
order -> db1
auth -> db2
`,
    },
    {
        id: 'network',
        name: '网络拓扑',
        category: '架构',
        engine: 'graphviz',
        description: '网络设备 + 连接',
        code: `digraph Network {
    rankdir=TB
    node [shape=box, style=rounded]

    Internet [shape=cloud, label="Internet"]
    FW [label="防火墙"]
    LB [label="负载均衡"]
    subgraph cluster_web { label="Web 层"; W1; W2; W3 }
    subgraph cluster_app { label="应用层"; A1; A2 }
    DB [shape=cylinder, label="数据库"]

    Internet -> FW -> LB
    LB -> W1; LB -> W2; LB -> W3
    W1 -> A1; W2 -> A1; W3 -> A2
    A1 -> DB; A2 -> DB
}
`,
    },

    // ── 其他 ──────────────────────────────────────────────────
    {
        id: 'pie',
        name: '饼图',
        category: '其他',
        engine: 'mermaid',
        description: '占比分布',
        code: `pie title 流量来源
    "搜索引擎" : 45
    "社交媒体" : 25
    "直接访问" : 20
    "推荐链接" : 10
`,
    },
    {
        id: 'journey',
        name: '用户旅程',
        category: '其他',
        engine: 'mermaid',
        description: '阶段 + 满意度',
        code: `journey
    title 用户购物之旅
    section 探索
      浏览首页: 5: 用户
      搜索商品: 4: 用户
      查看详情: 5: 用户
    section 下单
      加入购物车: 5: 用户
      填地址: 3: 用户
      支付: 2: 用户, 支付网关
    section 履约
      等待发货: 4: 用户
      收货: 5: 用户
`,
    },
    {
        id: 'git',
        name: 'Git 流程',
        category: '其他',
        engine: 'mermaid',
        description: 'Git 分支图',
        code: `gitGraph
    commit
    commit
    branch feature
    checkout feature
    commit
    commit
    checkout main
    merge feature
    commit
    branch hotfix
    checkout hotfix
    commit
    checkout main
    merge hotfix
`,
    },
    {
        id: 'whiteboard',
        name: '自由白板',
        category: '其他',
        engine: 'excalidraw',
        description: '空白画布，拖拽创作',
        code: JSON.stringify({ elements: [], appState: { viewBackgroundColor: '#ffffff' } }, null, 2),
    },
]

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
    '流程类', 'UML', '数据建模', '项目管理', '业务分析', '架构', '其他',
]
