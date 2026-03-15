package bootstrap

import (
	"encoding/json"
	"errors"
	"log/slog"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// seedTemplate defines a system template to be seeded on startup.
type seedTemplate struct {
	Name         string
	Slug         string
	Engine       string
	Summary      string
	Tags         []string
	TemplateBody string
}

// EnsureSystemTemplates seeds built-in diagram templates into the database.
// Uses slug as the unique key — existing templates are skipped.
func EnsureSystemTemplates(db *gorm.DB) error {
	templates := allSeedTemplates()
	created := 0

	for _, st := range templates {
		var existing models.Template
		err := db.Where("slug = ?", st.Slug).First(&existing).Error
		if err == nil {
			continue // already exists
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}

		tagsJSON, _ := json.Marshal(st.Tags)

		tmpl := models.Template{
			Kind:       "diagram",
			Engine:     st.Engine,
			Name:       st.Name,
			Slug:       st.Slug,
			Summary:    st.Summary,
			Tags:       string(tagsJSON),
			Status:     "active",
			Visibility: "system",
		}

		if err := db.Create(&tmpl).Error; err != nil {
			slog.Warn("创建系统模板失败", "slug", st.Slug, "error", err)
			continue
		}

		// Create initial version with the template body
		version := models.TemplateVersion{
			TemplateID:   tmpl.ID,
			VersionNo:    1,
			Title:        "Initial",
			TemplateBody: st.TemplateBody,
			IsDefault:    true,
		}
		if err := db.Create(&version).Error; err != nil {
			slog.Warn("创建系统模板版本失败", "slug", st.Slug, "error", err)
			continue
		}

		// Update latest version number
		db.Model(&tmpl).Update("latest_version_no", 1)

		created++
	}

	if created > 0 {
		slog.Info("系统模板导入完成", "created", created, "total", len(templates))
	}
	return nil
}

func allSeedTemplates() []seedTemplate {
	var all []seedTemplate
	all = append(all, mermaidTemplates()...)
	all = append(all, graphvizTemplates()...)
	all = append(all, d2Templates()...)
	all = append(all, plantumlTemplates()...)
	return all
}

// ── Mermaid 模板 ──

func mermaidTemplates() []seedTemplate {
	return []seedTemplate{
		{
			Name: "Git 五区五态流程图", Slug: "sys-mermaid-git-five-areas", Engine: "mermaid",
			Summary: "展示 Git 工作区、暂存区、本地仓库、本地远程仓库、远程仓库之间的操作流程",
			Tags:    []string{"git", "workflow", "sequence"},
			TemplateBody: `sequenceDiagram
    autonumber
    participant W as 工作区(Working Directory)
    participant S as 暂存区(Stage, Index)
    participant L as 本地仓库(版本库,commit History)
    participant LR as 本地远程仓库
    participant R as 远程仓库

    Note over W,R: Git 工作流程

    W->>S: git add
    S->>L: git commit
    L->>R: git push

    R-->>LR: git fetch
    LR-->>W: git merge

    R-->>W: git pull

    Note over L,R: 注："本地远程仓库"相当于是远程仓库在本地的镜像，每次pull/fetch都将与远程保持同步`,
		},
		{
			Name: "Raft 角色状态转换", Slug: "sys-mermaid-raft-state", Engine: "mermaid",
			Summary: "Raft 协议中 Follower / Candidate / Leader 三种角色的转换逻辑",
			Tags:    []string{"raft", "distributed", "state-machine"},
			TemplateBody: `stateDiagram-v2
    [*] --> Follower
    Follower --> Candidate : Election timeout
    Candidate --> Leader : Win election
    Candidate --> Follower : Receive valid leader heartbeat
    Leader --> Follower : Discover higher term
    Follower --> Follower : Receive leader heartbeat`,
		},
		{
			Name: "Hash Join 执行流程", Slug: "sys-mermaid-hashjoin-flow", Engine: "mermaid",
			Summary: "数据库 Inner Join 的 Hash Join 算法两阶段执行流程：Build Phase 和 Probe Phase",
			Tags:    []string{"database", "join", "algorithm"},
			TemplateBody: `graph LR
    subgraph Build[Build Phase]
        direction TB
        A[开始Build Phase] --> B[扫描 Inner Table]
        B --> C[计算Join Key的Hash值]
        C --> D[将tuple放入Hash Table对应桶中]
        D --> E{Inner Table扫描完成?}
        E -->|否| B
        E -->|是| F[Hash Table构建完成]
    end
    subgraph Probe[Probe Phase]
        direction TB
        G[开始Probe Phase] --> H[扫描Outer Table]
        H --> I[计算当前tuple的Hash值]
        I --> J[在Hash Table中查找匹配]
        J --> K{找到匹配且满足条件?}
        K -->|是| L[输出匹配结果]
        K -->|否| M{Outer Table扫描完成?}
        L --> M
        M -->|否| H
        M -->|是| N[Hash Join完成]
    end
    Build --> Probe`,
		},
		{
			Name: "完全二叉树", Slug: "sys-mermaid-binary-tree", Engine: "mermaid",
			Summary: "经典的 7 节点完全二叉树可视化",
			Tags:    []string{"data-structure", "tree", "binary-tree"},
			TemplateBody: `graph TD
    1("1")
    2("2")
    3("3")
    4("4")
    5("5")
    6("6")
    7("7")

    1 --> 2
    1 --> 3
    2 --> 4
    2 --> 5
    3 --> 6
    3 --> 7`,
		},
	}
}

// ── Graphviz 模板 ──

func graphvizTemplates() []seedTemplate {
	return []seedTemplate{
		{
			Name: "网站访问流程", Slug: "sys-graphviz-web-access", Engine: "graphviz",
			Summary: "用户浏览器 → DNS → 服务器 → CDN → 数据库 的完整网站访问流程",
			Tags:    []string{"web", "network", "flow"},
			TemplateBody: `digraph WebsiteAccessFlow {
    rankdir=LR;
    node [shape=box, style="rounded,filled", fontsize=10, width=1.2, height=0.3];
    edge [fontsize=10, penwidth=2, arrowsize=0.5];

    User [label="用户浏览器", fillcolor=lightblue];
    DNS [label="DNS 服务器", fillcolor=lightyellow];
    Server [label="网站服务器", fillcolor=lightpink];
    CDN [label="CDN 节点", fillcolor=lightgreen];
    Database [label="数据库", fillcolor=lightsalmon];

    User -> DNS [label="1. 查询域名解析", color=blue];
    DNS -> User [label="2. 返回服务器 IP", color=blue];
    User -> Server [label="3. 发送 HTTP 请求", color=blue];
    Server -> CDN [label="4. 请求静态资源", color=green];
    CDN -> Server [label="5. 返回静态资源", color=green];
    Server -> Database [label="6. 查询数据", color=red];
    Database -> Server [label="7. 返回数据", color=red];
    Server -> User [label="8. 返回网页内容", color=blue];
}`,
		},
		{
			Name: "红黑树", Slug: "sys-graphviz-rbtree", Engine: "graphviz",
			Summary: "红黑树数据结构可视化，展示红黑节点和父子关系",
			Tags:    []string{"data-structure", "tree", "red-black"},
			TemplateBody: `digraph G {
    node [shape=circle, style=filled, fontcolor=white];
    8 [label="8", color=black];
    4 [label="4", color=red];
    12 [label="12", color=red];
    2 [label="2", color=black];
    6 [label="6", color=black];
    10 [label="10", color=black];
    14 [label="14", color=black];
    8 -> 4;
    8 -> 12;
    4 -> 2;
    4 -> 6;
    12 -> 10;
    12 -> 14;
}`,
		},
		{
			Name: "SQL 引擎执行过程", Slug: "sys-graphviz-sql-engine", Engine: "graphviz",
			Summary: "PostgreSQL SQL 引擎的四阶段流水线：Parser → Analyzer → Planner → Executor",
			Tags:    []string{"database", "sql", "postgresql"},
			TemplateBody: `digraph SQLExecutionFlow {
    rankdir=LR;
    node [fontname="Arial", fontsize=12];
    edge [fontname="Arial", fontsize=10];
    node [shape=box, style=filled, color=lightblue];
    SQLStatement [label="SQL Statement"];
    ParseTree [label="Parse Tree"];
    QueryTree [label="Query Tree"];
    PlanTree [label="Plan Tree"];
    ExecutionResult [label="Execution Result"];
    node [shape=ellipse, style=filled, color=lightgreen];
    Parser [label="Parser"];
    Analyzer [label="Analyzer"];
    Planner [label="Planner"];
    Executor [label="Executor"];
    SQLStatement -> Parser [label="输入"];
    Parser -> ParseTree [label="生成"];
    ParseTree -> Analyzer [label="解析"];
    Analyzer -> QueryTree [label="优化"];
    QueryTree -> Planner [label="转换"];
    Planner -> PlanTree [label="生成"];
    PlanTree -> Executor [label="执行"];
    Executor -> ExecutionResult [label="输出"];
}`,
		},
		{
			Name: "Raft 角色转换 (Graphviz)", Slug: "sys-graphviz-raft-roles", Engine: "graphviz",
			Summary: "Raft 协议角色转换的经典有向图",
			Tags:    []string{"raft", "distributed", "consensus"},
			TemplateBody: `digraph raft_roles {
    rankdir=LR;
    Follower -> Candidate [label="Election timeout"];
    Candidate -> Leader [label="Win election"];
    Candidate -> Follower [label="Receive leader heartbeat"];
    Leader -> Follower [label="Discover higher term"];
    Follower -> Follower [label="Receive leader heartbeat"];
    start [shape=point];
    start -> Follower;
}`,
		},
		{
			Name: "状态机模型", Slug: "sys-graphviz-state-machine", Engine: "graphviz",
			Summary: "通用状态机模型：三状态循环转换 + 特性说明",
			Tags:    []string{"state-machine", "pattern", "design"},
			TemplateBody: `digraph StateMachine {
    rankdir=LR;
    label="状态机模型";
    labelloc="t";
    fontsize=24;
    node [shape=circle, style=filled, width=1, height=1];
    A [label="状态A", fillcolor="#FFCCCC", color="#FF0000", penwidth=2];
    B [label="状态B", fillcolor="#CCFFCC", color="#00FF00", penwidth=2];
    C [label="状态C", fillcolor="#CCCCFF", color="#0000FF", penwidth=2];
    start [shape=point, width=0.2, height=0.2, fillcolor=black];
    output [label="输出", shape=box, style="filled,dashed", fillcolor="#FFFFCC"];
    start -> A [penwidth=2];
    A -> B [label="命令1", penwidth=2];
    B -> C [label="命令2", penwidth=2];
    C -> A [label="命令3", penwidth=2];
    B -> A [label="命令4", penwidth=2];
    C -> output [style=dashed];
}`,
		},
	}
}

// ── D2 模板 ──

func d2Templates() []seedTemplate {
	return []seedTemplate{
		{
			Name: "D2 官方示例 — 网络拓扑", Slug: "sys-d2-official-network", Engine: "d2",
			Summary: "D2 官方经典示例：展示网络拓扑、用户交互、数据处理的复杂嵌套结构",
			Tags:    []string{"d2", "network", "official"},
			TemplateBody: `network: {
  cell tower: {
    satellites: {
      shape: stored_data
      style.multiple: true
    }
    transmitter
    satellites -> transmitter: send
    satellites -> transmitter: send
    satellites -> transmitter: send
  }
  online portal: {
    ui: {shape: hexagon}
  }
  data processor: {
    storage: {
      shape: cylinder
      style.multiple: true
    }
  }
  cell tower.transmitter -> data processor.storage: phone logs
}

user: {
  shape: person
  width: 130
}

user -> network.cell tower: make call
user -> network.online portal.ui: access {
  style.stroke-dash: 3
}

api server -> network.online portal.ui: display
api server -> logs: persist
logs: {shape: page; style.multiple: true}

network.data processor -> api server`,
		},
		{
			Name: "MCP 协议架构", Slug: "sys-d2-mcp-architecture", Engine: "d2",
			Summary: "Model Context Protocol 的核心架构：用户 → MCP 主机 → MCP 服务器 → 数据来源",
			Tags:    []string{"mcp", "ai", "architecture"},
			TemplateBody: `user: 用户 {
  shape: person
}

mcp_host: MCP主机 {
  style.fill: "#FFFFCC"
  ai_model: AI模型/LLM {
    style.fill: "#FFCCCC"
  }
  mcp_client: MCP客户端 {
    style.fill: "#CCCCFF"
  }
  ai_model -> mcp_client: 请求工具/资源
  mcp_client -> ai_model: 返回结果
}

mcp_server: MCP服务器 {
  style.fill: "#CCFFCC"
  tools: 工具(Tools) {style.fill: "#FFDDDD"}
  resources: 资源(Resources) {style.fill: "#FFCCFF"}
  prompts: 提示(Prompts) {style.fill: "#FFFFAA"}
}

data_sources: 数据来源 {
  local_data: 本地数据源 {shape: cylinder; style.fill: "#DDDDDD"}
  remote_service: 远程服务 {shape: cloud; style.fill: "#DDDDDD"}
}

user -> mcp_host: 输入
mcp_host -> user: 输出
mcp_host.mcp_client <-> mcp_server: 双向通信
mcp_server.tools -> data_sources.local_data: 调用
mcp_server.tools -> data_sources.remote_service: 调用
mcp_server.resources -> data_sources.local_data: 获取`,
		},
		{
			Name: "Raft 任期号变更逻辑", Slug: "sys-d2-raft-term", Engine: "d2",
			Summary: "Raft 协议中全局任期号变更和单节点任期号变更的详细流程",
			Tags:    []string{"raft", "distributed", "election"},
			TemplateBody: `title: {
  label: Raft任期号变更逻辑
  near: top-center
  shape: text
  style: {font-size: 20; bold: true}
}

全局任期号变更: {
  style: {fill: "#f5f5f5"; stroke: "#cccccc"}
  初始状态: {label: "初始状态\n(Term=0)"; shape: rectangle; style.fill: "#e6f7ff"}
  选举超时: {label: "选举超时"; shape: oval; style.fill: "#ffffcc"}
  候选人: {label: "节点变为候选人\n增加任期号(Term+1)"; shape: rectangle; style.fill: "#e6f7ff"}
  发起选举: {label: "发起选举"; shape: rectangle; style.fill: "#e6f7ff"}
  获得多数票: {label: "获得多数票?"; shape: diamond; style.fill: "#ffcccc"}
  新Leader: {label: "成为新Leader\n(新任期开始)"; shape: rectangle; style.fill: "#ccffcc"}
  选举失败: {label: "选举失败"; shape: rectangle; style.fill: "#e6f7ff"}
  初始状态 -> 选举超时
  选举超时 -> 候选人
  候选人 -> 发起选举
  发起选举 -> 获得多数票
  获得多数票 -> 新Leader: {label: "是"}
  获得多数票 -> 选举失败: {label: "否"}
  选举失败 -> 选举超时: {label: "再次超时"}
}

单个节点任期号变更: {
  style: {fill: "#f5f5f5"; stroke: "#cccccc"}
  节点状态: {label: "节点当前状态\n(当前Term=n)"; shape: rectangle; style.fill: "#e6f7ff"}
  更高任期: {label: "收到更高任期号RPC\n(Term=m, m>n)"; shape: oval; style.fill: "#ffffcc"}
  更新任期: {label: "更新任期号\n(Term=m)"; shape: rectangle; style.fill: "#e6f7ff"}
  转为Follower: {label: "转为Follower"; shape: rectangle; style.fill: "#ccffcc"}
  节点状态 -> 更高任期
  更高任期 -> 更新任期
  更新任期 -> 转为Follower
}

全局任期号变更.新Leader -> 单个节点任期号变更.节点状态: {
  label: "影响集群中所有节点"
  style.stroke-dash: 5
}`,
		},
	}
}

// ── PlantUML 模板 ──

func plantumlTemplates() []seedTemplate {
	return []seedTemplate{
		{
			Name: "PD Server 结构体", Slug: "sys-plantuml-pd-server", Engine: "plantuml",
			Summary: "TiDB PD Server 的完整结构体字段展示（JSON 格式）",
			Tags:    []string{"tidb", "pd", "struct"},
			TemplateBody: `@startjson
#highlight "StructName"
#highlight "member" / "StructName"
{
  "StructName": "Server",
  "DiagnosticsServer": "diagnosticspb.DiagnosticsServer",
  "isRunning": "int64",
  "startTimestamp": "int64",
  "cfg": "*config.Config",
  "handler": "*Handler",
  "ctx": "context.Context",
  "serverLoopCtx": "context.Context",
  "serverLoopCancel": "func()",
  "member": {
      "StructName": "*member.EmbeddedEtcdMember",
      "leadership": "*election.Leadership",
      "leader": "atomic.Value",
      "etcd": "*embed.Etcd",
      "client": "*clientv3.Client",
      "id": "uint64"
  },
  "client": "*clientv3.Client",
  "storage": "storage.Storage",
  "basicCluster": "*core.BasicCluster",
  "cluster": "*cluster.RaftCluster"
}
@endjson`,
		},
		{
			Name: "MCP 执行流程 (PlantUML)", Slug: "sys-plantuml-mcp-flow", Engine: "plantuml",
			Summary: "Model Context Protocol 架构的组件图",
			Tags:    []string{"mcp", "ai", "plantuml"},
			TemplateBody: `@startuml MCP_Architecture

skinparam componentStyle rectangle
skinparam backgroundColor white

actor "用户" as User
rectangle "MCP主机" as MCPHost {
    component "AI模型/LLM" as AIModel #Pink
    component "MCP客户端" as MCPClient #LightBlue
}

rectangle "MCP服务器" as MCPServer #LightGreen {
    component "工具(Tools)" as Tools #LightCoral
    component "资源(Resources)" as Resources #Plum
    component "提示(Prompts)" as Prompts #LightYellow
}

database "本地数据源" as LocalData
cloud "远程服务" as RemoteService

User -down-> MCPHost : 输入指令
MCPHost -up-> User : 返回结果

AIModel -right-> MCPClient : 请求工具/资源
MCPClient -left-> AIModel : 返回结果

MCPClient <--> MCPServer : 双向通信

Tools -down-> LocalData : 调用
Tools -down-> RemoteService : 调用
Resources -down-> LocalData : 获取

@enduml`,
		},
	}
}
