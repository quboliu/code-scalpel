# CodeScalpel v2 概要设计（HLD）

| 项 | 值 |
| --- | --- |
| 文档层级 | 概要设计：承接 [GOAL.md](../../GOAL.md)（基石），约束后续 ADR 与各任务详细设计 |
| 适用版本 | v2（当前无上线用户、无存量数据包袱，允许结构性重构） |
| 现状底座 | v1 全库勘察事实清单，见 `agentic/tasks/202606110139-v2-overall-design/02-current-state.md` |
| 图表真源 | 全部架构图以 mermaid 为真源（可 diff、可维护、GitHub 直接渲染） |
| 修订纪律 | 本文档随 GOAL.md 修订或重大架构决策修订；单点决策落 `docs/adr/`，不回写本文档细节 |

---

## 一、设计输入与总体判断

### 1.1 文档层级与职责

```text
GOAL.md（why / what：使命、原则、能力边界、非目标、质量基线）
   ↓ 约束
本文档（how 概要：分层架构、模块边界、关键决策、数据骨架、演进路线）
   ↓ 约束
docs/adr/（单点技术决策）＋ agentic/tasks/<id>/03-design.md（任务级详细设计）
```

本文档的深度边界：到「模块边界 + 数据模型骨架 + 关键流程」为止。任何需要展开字段、接口签名、算法细节的内容，归属各任务的详细设计。

### 1.2 v2 的重构许可与边界

- **许可**：项目尚未上线、无外部用户，重构的实施成本由 Agent 承担，因此不设「兼容旧行为」的包袱；strangler 残留路径一律收口删除，不保留双轨。
- **边界**：重构不得违反工程纪律——迁移不丢功能、对等验证后才切换（cutover）、症状级验证而非「构建通过」即宣称完成。
- **不可动项**：GOAL.md 的原则与非目标；ADR 0001 词表（IR 节点/边类型的唯一真理源）；`pkg/ircontract` 良构契约。

### 1.3 总体判断

v1 各层成熟度不均衡，v2 的主线由此导出：

| 层 | v1 成熟度 | 判断 |
| --- | --- | --- |
| 事实层（语义引擎 + IR + 图谱） | 高 | 七语言引擎、IR 契约、增量写入均已稳定，**保留为基本盘** |
| 智能层（Harness + Cody） | 中 | 统一循环已落地，但 planner / draw 旧路径 / QA 开关三处 strangler 未收口，**清尾** |
| 平台基座 | 低-中 | 资产 owner/visibility 三套各表；记忆仅用户级 JSON 文件；沉淀缺脚本与事件轴，**重点重构** |
| 表面层 | 低 | 仅 Web + REST；MCP 只有 stdio 形态；IM 缺失，**重点补建** |
| 能力域 | 不均 | 能力一仅静态分析完整；术语册、评估镜头、执行底座均未起步，**按 GOAL 补全** |

**v2 主线一句话：收口智能层、重构平台基座、补建表面层与能力域，使架构与 GOAL.md 的八段承诺完全对齐。**

---

## 二、现状基线与处置策略

### 2.1 处置四分法

| 处置 | 含义 | 判定标准 |
| --- | --- | --- |
| **保留** | 不动或仅小幅扩展 | 与 GOAL 对齐且工程质量达标 |
| **收口** | 删除旧路径 / 完成挂账迁移 / 统一命名 | strangler 残留、双轨并存、词表漂移 |
| **重构** | 结构性改造，对等验证后切换 | 与 GOAL 冲突或无法承载 v2 新能力 |
| **新增** | 全新子系统 | GOAL 已承诺但 v1 不存在 |

### 2.2 模块处置总表

| v1 模块 | 处置 | v2 归宿 |
| --- | --- | --- |
| 多语言语义引擎（`pkg/analyzer/*`）+ IR proto + `pkg/ircontract` | 保留 | 事实层基本盘；tree-sitter 仅产节点不产边的边界升格为合同条款 |
| Neo4j 写入（`pkg/graph/neo4j`，含增量与并发限流） | 保留 | 事实层；新增布局坐标写入口 |
| PG SKIP LOCKED 队列 + LISTEN/NOTIFY（`pkg/queue`） | 保留 | 扩展为平台事件总线的承载机制 |
| Space / CAS / Yjs 协作（`project_space_*` + hocuspocus） | 保留 | 产物落盘目的地 |
| 统一会话存储 + contextmanager（ADR 0016） | 保留 | 智能层基本盘 |
| Routine 调度（ADR 0017，`pkg/routine`） | 保留 | 沉淀机制的定时触发轴；扩充预制 handler |
| 统一 skills 表 + seed 机制 | 保留 | 扩展 `target_type` 承载评估镜头 |
| compose 部署族 + Prometheus / Grafana | 保留 | 质量基线承载（ADR 0018 perf 套件扩展） |
| Planner 旧路径（`pkg/agent/planner.go` + fallback） | 收口 | 删除；不支持 tool_use 的 provider 列入「不支持清单」，不做降级伪装 |
| Draw chat 旧单发路径（strangler） | 收口（已完成） | M0 取证证实旧路径已删、`runUnified` 为唯一路径，仅余陈旧注释待清理 |
| Unified QA 开关（默认关闭）+ 旧 text-to-Cypher 路径 | 收口 | 默认开启，删除旧路径与开关 |
| advisor 命名残留（模型 DTO / 前端 store / API 路由） | 收口 | 全面更名 cody，删除适配层 |
| visibility 查询层残留 `'system'` 词表 | 收口 | 与已完成的数据迁移对齐，二元词表贯穿 |
| markdown 模板双目录 | 保留（勘察结论已证伪） | M0 取证证实两目录为「骨架 + 示例」配对设计而非重复，按设计配对入库，不合并 |
| Space blob backfill 长期挂账 | 收口 | 一次性跑完并退役该 worker 模式 |
| GlobalMemoryStore（用户级 JSON 文件） | 重构 | PG `memories` 表（用户级 + 项目级，pgvector 检索） |
| MCP（仅 stdio） | 重构 | 双形态：stdio（本地）+ Streamable HTTP（远程，PAT 鉴权） |
| 图谱可视化（运行时力导向布局） | 重构 | 离线预计算确定性布局（地图级承诺） |
| 资产 owner / visibility 三套各表 | 重构 | 统一资产内核「一把梯子」（P 级，分期） |
| `pkg/rag` | 重构 | 职责收敛为「图谱 enrichment（embedding 补写）+ 检索工具」，旧 QA 管线残余删除 |
| Neo4j `entity_embedding` 空置索引 | 重构 | enrichment job 补写向量（归智能层衍生物，不进 WriteIR） |
| 术语册引擎 / 评估镜头库 / 执行底座 / IM 网关 / 脚本资产 / 价值对账基准 / Git 桥接 | 新增 | 见第四、五章 |

### 2.3 技术债清偿对照

02-current-state.md 第 9 节的八条技术债，全部映射到上表「收口 / 重构」行；清偿时间归入第八章里程碑 M0 与 M2，不单独立项漂移。

---

## 三、总体架构

### 3.1 系统上下文（C4 第一层）

```mermaid
flowchart LR
    Dev["人类工程师"] -->|"浏览图·文·表·册 / 对话"| Web["Web 应用"]
    Dev -->|"IM 消息"| IMC["IM 渠道<br/>Telegram / Slack / 微信"]
    Ext["外部 Code Agent<br/>Claude Code / Cursor / Codex"] -->|"MCP 工具调用"| MCPS["MCP Server"]
    Third["第三方系统"] -->|"REST"| API["REST API"]

    subgraph CS["CodeScalpel 平台"]
        Web --> Core["统一内核<br/>Cody + Harness + 平台基座 + 事实层"]
        IMGW["IM 网关"] --> Core
        MCPS --> Core
        API --> Core
    end

    IMC --> IMGW
    Core -->|"LLM 调用"| LLM["LLM Provider<br/>DeepSeek / Claude / OpenAI / Qwen / …"]
    Core -->|"动态分析 / 生成验证任务"| RUN["自托管 Runner<br/>用户私有容器 / VM"]
    RUN -->|"部署并运行"| Demo["被分析项目 Demo"]
    GH["GitHub<br/>拉取源仓库 / 推送目标仓库<br/>（可为不同仓库）"] -->|"拉取代码"| Core
    Core -->|"推送产出"| GH
```

要点：四个表面（Web / REST / MCP / IM）共用同一个内核，对应 GOAL「五、对外表面」；执行环境在用户侧（自托管），对应原则六「云原生但不绑死云」；代码托管现阶段仅复用 GitHub（拉取与推送双通道，源与目标可为不同仓库），自建托管为远期愿景（GOAL 基座 5）。

### 3.2 分层架构

```mermaid
flowchart TB
    subgraph L6["表面层 Surfaces"]
        WebUI["Web 应用"]
        REST["REST API"]
        MCP2["MCP Server<br/>stdio + Streamable HTTP"]
        IMG["IM 网关"]
    end
    subgraph L5["智能层 Intelligence"]
        CODY["Cody 全局智能体"]
        LOOP["统一 Agent Harness<br/>单一流式 tool-use 循环"]
        SK["Skill / 子 Agent"]
    end
    subgraph L4["能力域 Capabilities"]
        READ["解读域<br/>四产物流水线：图·文·表·册"]
        ASSESS["评估域<br/>评估镜头 × 评估运行"]
        GEN["生成域<br/>范式引导生成"]
    end
    subgraph L3["平台基座 Substrate"]
        ASSET["统一资产模型"]
        MEM["记忆系统"]
        SED["沉淀：脚本·Hook / 范式 / Skill"]
        ROUT["Routine + 事件总线"]
        OBS["可观测性"]
    end
    subgraph L2["事实层 Facts（无 LLM）"]
        ENG["多语言语义引擎"]
        IRX["IR 统一中间表示"]
        KG["知识图谱 + 术语 + 指标"]
    end
    subgraph L1["执行底座 Execution"]
        RGW["Runner 网关 + 自托管 Runner"]
    end
    subgraph L0["存储 Storage"]
        PG[("PostgreSQL + pgvector")]
        NEO[("Neo4j")]
        OBJ[("MinIO")]
        RED[("Redis")]
    end

    L6 --> L5 --> L4 --> L3 --> L2
    L4 --> L1
    L2 --> L0
    L3 --> L0
```

**分层契约（五条）：**

1. **事实层无 LLM**：L2 只产确定性事实（节点、边、术语候选证据、指标）；任何 LLM 衍生物（embedding、摘要、解读）属于 L3/L4 的 enrichment，写入时标注来源层。
2. **智能层单内核**：L5 只有一个 Agent 循环；一切能力（画图、查图谱、写文档、跑评估、派 Runner 任务）皆为循环内 tool，无第二条执行路径。
3. **能力域只组合，不自持基础设施**：L4 的三个域消费 L2 事实与 L3 基座服务，自身不直连存储做私有持久化。
4. **表面层薄适配**：L6 只做协议转换与鉴权，业务语义一律下沉；四个表面共享同一鉴权主体模型（JWT / PAT 映射到同一 user）。
5. **双读者贯穿**：L4 每类产物注册时必须同时声明「人读形态」（Web 渲染）与「机器消费形态」（MCP / API 工具），缺一不得注册。

### 3.3 模块地图（Go 包级）

| 包 | 处置 | 职责 |
| --- | --- | --- |
| `pkg/analyzer/*` | 保留 | 七语言语义引擎，subprocess 隔离 + IR proto 合同 |
| `pkg/graph` | 保留＋扩展 | Neo4j 读写、ircontract 校验门、**新增 layout 子包（布局预计算）** |
| `pkg/queue` | 保留＋扩展 | 任务队列；承载 `pkg/events` 事件总线的投递机制 |
| `pkg/agent` | 重构（瘦身） | 统一 Harness：循环、工具注册表、provider registry、conversation、contextmanager；**删除 planner、advisor DTO 适配** |
| `pkg/assets` | **新增** | 统一资产内核：owner + visibility + published 指针 + fork/reference 通用语义 |
| `pkg/memory` | **新增**（自 `pkg/agent` 拆出重构） | 用户级 + 项目级记忆：PG 存储、pgvector 检索、记忆写入策略 |
| `pkg/events` | **新增** | 平台事件总线：`analysis.completed` / `asset.published` / `run.finished` 等；hook 订阅分发 |
| `pkg/lexicon` | **新增** | 术语册引擎：概念抽取编排、三级映射、md/CSV 导出、全局聚合 |
| `pkg/artifact` | **新增** | 四产物流水线编排器：产物注册（双形态强制）、Space 落盘、资产行创建 |
| `pkg/assessment` | **新增** | 评估域：镜头蒸馏管线、评估运行、维度化报告 |
| `pkg/runner` | **新增** | 执行底座网关：Runner 注册、任务派发、运行时证据回收 |
| `pkg/gateway/im` | **新增** | IM 渠道 adapter、身份绑定、出站渲染降级 |
| `pkg/benchmark` | **新增** | 质量基线：容量压测编排（承接 ADR 0018）+ 价值对账双臂 harness |
| `pkg/scm` | **新增** | Git 平台桥接：GitHub 拉取 / 推送、凭证管理；ScmProvider 接口为远期自建托管留位 |
| `pkg/mcp` | 重构 | 双 transport（stdio + Streamable HTTP）、PAT 鉴权、工具面扩展 |
| `pkg/rag` | 重构 | 收敛为图谱 enrichment（embedding 补写）+ 语义检索工具 |
| `pkg/routine` | 保留＋扩展 | 定时轴；预制 handler 扩充（夜间范式提取、健康巡检、术语册刷新） |
| `pkg/api` | 保留＋扩展 | REST 表面；`/advisor/*` 更名 `/cody/*` |

前端（`web/app`）随表面层与命名收口同步调整：`useAdvisorStore` 更名、`/studio` 按 ADR 0013 资产模型重构；路由骨架整体保留。

---

## 四、关键设计决策（D1–D12）

| # | 决策 | 类型 | 对应 GOAL 条款 |
| --- | --- | --- | --- |
| D1 | 智能层单内核收口 | 收口 | 四.4（不另立对话内核）、禁止事项（根本解） |
| D2 | 事实层纯确定性合同 | 收口＋重构 | 原则一、非目标 6 |
| D3 | 四产物流水线与术语册引擎 | 新增 | 能力一、原则五 |
| D4 | 统一资产内核「一把梯子」 | 重构（P 级） | 基座 1（北极星） |
| D5 | 记忆系统一等化 | 重构 | 基座 3 |
| D6 | MCP 双形态与工具面扩展 | 重构 | 表面 2、原则二 |
| D7 | 执行底座（自托管 Runner） | 新增 | 能力一 1.1 / 能力三、原则六 |
| D8 | 沉淀三分法与事件总线 | 新增 | 原则三、基座 2 |
| D9 | 评估镜头库 | 新增 | 能力二 |
| D10 | 地图级确定性布局 | 重构 | 能力一 1.3 |
| D11 | IM 渠道网关 | 新增 | 表面 4、非目标 4 |
| D12 | 质量基线工程化 | 新增 | 质量基线全章 |
| D13 | Git 桥接（拉取 / 推送双通道） | 新增 | 基座 5（代码托管：复用 GitHub，远期自建） |

### D1 智能层单内核收口

删除 `runPlannerBased` 与 `planner.go`；Draw chat 旧单发路径删除，全量走统一 Engine；Unified QA 默认开启并删除旧 text-to-Cypher 路径与环境开关；advisor 命名（后端 DTO、API 路由、前端 store）全面更名 cody 并删除适配层。对不支持 tool_use 的 LLM provider，明确列入「不支持清单」并在配置校验时拒绝，而非以 planner 降级伪装可用——这是「根本解」纪律在架构上的体现。

### D2 事实层纯确定性合同

分析引擎合同三要素固化：**进程隔离**（subprocess + stdout proto）、**IR proto**（ADR 0001 词表）、**ircontract 良构校验**（写入门与测试共用同一检测）。两条边界条款：

- tree-sitter fallback 仅产符号节点、**不产任何边**——语法级手段不允许制造关系事实，与非目标 6 一致；
- 图谱节点 embedding 属于智能层衍生物，由独立 enrichment job 补写（解决 v1 `entity_embedding` 空置索引问题），`WriteIR` 保持无 LLM 依赖。

### D3 四产物流水线与术语册引擎

`analysis.completed` 事件触发产物编排器（`pkg/artifact`），按「图、文、表、册」四轨并行产出并统一注册（注册时强制双形态声明）。术语册引擎（`pkg/lexicon`）为新增子系统：从事实层（图谱节点、符号、注释、README）提取概念候选，由 LLM 归一为领域专业术语，按「项目 → 模块 → 文件」三级映射落库，导出 markdown 表格与 CSV；跨项目聚合为全局术语视图。详见 5.2。

### D4 统一资产内核「一把梯子」（P 级）

v1 的 owner / visibility 三套各表（图用 source_kind + 版本指针、文用 collection.owner + revision 指针、范式与 skill 用 visibility 枚举）收敛为统一三件套：**`owner_id` + `visibility(private|public)` + `published_version_id` 指针**，fork / reference 语义在 `pkg/assets` 内核统一实现，各资产类型表保留自身专有列。属 P 级数据模型重构，须独立 ADR 细化分期与回滚方案；因无线上用户，可一次性迁移，但迁移脚本仍须可回滚、迁移前后对等验证。

### D5 记忆系统一等化

GlobalMemoryStore（JSON 文件）重构为 PG `memories` 表：`scope(user|project)` + `owner_id` + `project_id?` + `kind` + `content` + `embedding(pgvector)`。新增项目级记忆：产物流水线与评估运行的结论、用户对分析结果的纠偏，自动沉淀为项目记忆；Agent 经 memory tool 读写，检索走向量 + 标签双路。

### D6 MCP 双形态与工具面扩展

保留 stdio transport（本地单机场景）；新增 Streamable HTTP transport，挂载于 server 进程，PAT（Personal Access Token）鉴权并按 owner 限定资源边界。工具面从 v1 的 10 类图谱工具扩展为四组：图谱查询、术语册查询（`lexicon_lookup`）、评估结论查询、文档与图集检索。这是「双读者」原则的机器侧出口，也是对外讲述基础设施定位的载体。

### D7 执行底座（自托管 Runner）

用户私有容器 / VM 内运行 Runner 常驻进程，**出站长连接**注册到平台 Runner 网关（`pkg/runner`），平台不需入站访问用户环境。网关派发两类任务：动态分析（部署被分析项目为 Demo、采集运行时证据——三层次解读的第二层）与生成验证（能力三产出的代码在受控环境构建、部署、冒烟）。安全模型与 ADR 0017 同源：owner 身份执行 + 副作用档位审批。

### D8 沉淀三分法与事件总线

新增 `scripts` 资产类型（确定性脚本 / hook，纳入统一资产梯子）；新增平台事件总线（`pkg/events`，复用 PG NOTIFY 投递）。触发双轴落地：**hook = 事件订阅 → 脚本或 skill**；**Routine = 定时触发**（既有）。脚本执行的 RCE 风险延续 ADR 0017 的延后决策——v2 第一期脚本仅允许平台白名单运行时（受限解释器），任意脚本执行待安全方案另立 ADR。

### D9 评估镜头库

评估镜头（assessment lens）= 由社区开源 dev skill 蒸馏而成的评估范式，管线为「导入 → 蒸馏（祈使句转疑问句检查项）→ 人工评审 → 入库（skills 表 `target_type=assess`）」。评估运行（AssessmentRun）= 镜头集 × 项目事实层 → 维度化评估报告（注册为「文」类产物）。镜头作为资产参与 Market 与 fork。

### D10 地图级确定性布局

布局从前端运行时力导向改为**离线预计算管道**：社区检测（Louvain/Leiden）→ 社区级布局（全局稳定相对位置）→ 社区内节点布局 → 坐标固化为 Neo4j 节点属性。增量分析后仅局部重排，全局锚点不变。前端退化为只读渲染 + 语义缩放（社区 → 文件 → 符号三级 zoom）。详见 5.7。

### D11 IM 渠道网关

`pkg/gateway/im` 提供渠道 adapter（v2 先行 Telegram / Slack，微信因接入政策后行）、IM 账号与平台用户的身份绑定、出站消息渲染降级（markdown → 渠道格式）。IM 消息进入统一会话（surface=`im:<channel>`），背后是同一个 Cody——不新增任何对话内核。

### D12 质量基线工程化

`pkg/benchmark` 承载两轨：**容量轨**沿 ADR 0018 perf 套件扩展（最大项目数、最大并发分析数，定期产报告）；**价值对账轨**为新建双臂 harness——固定代码理解任务集，A 臂挂图谱工具、B 臂仅文本检索工具，度量 token 消耗、工具调用次数、回答正确率，报告入库并可对外引用。

### D13 Git 桥接（拉取 / 推送双通道）

新增 `pkg/scm`：`ScmProvider` 接口 + GitHub 实现。**拉取通道**——从指定 GitHub 仓库克隆代码作为 Codeset 输入，与既有 zip 上传并列为两条输入通道；**推送通道**——将平台产出（能力三生成与迭代的代码、以及文档等产物）推送到指定目标仓库；**源仓库与目标仓库解耦**，允许为不同仓库。凭证（PAT / deploy key）作为 owner-scoped 资产加密存储，绝不进入日志与产物。接口抽象为远期自建托管（GOAL 基座 5 终极愿景）保留替换位：自建落地时仅替换 provider 实现，上层输入输出语义不变。

---

## 五、子系统概要设计

### 5.1 事实层：语义引擎与图谱

职责与 v1 一致（引擎 → IR → 校验 → 图谱），v2 仅两处增强：enrichment job 补写节点 embedding（D2）；布局管道写入坐标属性（D10）。引擎合同、并发写限流、增量写入路径全部保留。

### 5.2 解读产物流水线与术语册引擎（能力一）

```mermaid
sequenceDiagram
    participant U as 用户 / Routine
    participant S as server
    participant W as 分析 Worker
    participant G as Neo4j 图谱
    participant P as 产物编排器 pkg/artifact
    participant L as 术语册引擎 pkg/lexicon
    participant A as 生成 Agent

    U->>S: 上传 / 自 GitHub 拉取 Codeset，触发分析
    S->>W: jobs 入队（SKIP LOCKED + NOTIFY）
    W->>W: 语义引擎解析 → IR（ircontract 校验）
    W->>G: WriteIR / WriteIRIncremental
    W-->>S: analysis.completed 事件
    S->>P: 启动四产物流水线
    P->>G: 读取子图与指标
    par 图
        P->>P: 布局预计算 → 图谱浏览就绪
    and 册
        P->>L: 概念候选抽取 → LLM 术语归一
        L-->>P: 术语册（markdown + CSV，三级映射）
    and 文 与 表
        P->>A: 解读报告 / 架构图生成（挂写作与绘图范式）
    end
    P->>S: 产物注册（Space 落盘 + 资产行 + 项目记忆沉淀）
```

术语册数据模型骨架（详设另出）：

| 字段 | 说明 |
| --- | --- |
| `project_id` / `scope` | 三级映射：project / module / file |
| `term` / `definition` / `aliases` | 专业术语、定义、同义词 |
| `evidence_refs` | 指向图谱节点 / 源码位置的证据引用（事实层锚点） |
| `domain` | 所属领域（用于跨项目全局聚合） |

设计要点：概念候选来自事实层（确定性），术语归一与定义由 LLM 完成（智能层），二者来源分层标注——与原则一对齐。导出物（markdown 表格 + CSV）注册为「册」类产物，同时通过 MCP `lexicon_lookup` 暴露机器形态。

### 5.3 评估子系统（能力二）

```mermaid
flowchart LR
    SRC["社区开源 dev skill"] --> IMP["导入"]
    IMP --> DIS["蒸馏：祈使句 → 疑问句检查项"]
    DIS --> REV["人工评审"]
    REV --> LENS["评估镜头资产<br/>skills 表 target_type=assess"]
    LENS --> RUNX["评估运行 AssessmentRun"]
    FACT["项目事实层<br/>图谱 + 指标 + 动态证据"] --> RUNX
    RUNX --> RPT["维度化评估报告<br/>注册为文类产物"]
    RPT --> MEMW["结论沉淀入项目记忆"]
```

评估运行的证据来源优先级：事实层数据 > 运行时证据（执行底座可用时）> LLM 推断；报告中每项结论标注证据档位，与调试纪律的证据观一致。

### 5.4 生成子系统与执行底座（能力三）

```mermaid
sequenceDiagram
    participant U as 用户
    participant C as 生成域（统一 Harness）
    participant R as Runner 网关 pkg/runner
    participant SR as 自托管 Runner
    U->>C: 新项目需求（选定架构范式）
    C->>C: 范式引导生成代码
    C->>R: 验证任务派发
    R->>SR: 经出站长连接下发
    SR->>SR: 构建 → 部署 Demo → 冒烟探针
    SR-->>R: 运行时证据（日志 / 指标 / 探针结果）
    R-->>C: 验证结论
    C-->>U: 交付（代码 + 症状级验证报告）
```

执行底座同时服务动态分析（三层次第二层）：同一网关、同一安全模型，仅任务类型不同。Runner 协议要点：出站注册、心跳、任务租约、证据分片回传；安全模型（owner 身份 + 副作用档位）沿用 ADR 0017。

### 5.5 平台基座：资产、记忆、沉淀

**统一资产内核**（D4）：`pkg/assets` 提供三件套语义与 fork / reference 通用实现；各资产类型表保留专有列，仅收敛公共骨架。

**记忆系统**（D5）：写入策略采用「自动沉淀 + 显式确认」双路——流水线与评估结论自动写入（标注 auto），用户纠偏经确认写入（标注 confirmed），检索时 confirmed 优先。

**沉淀三分法与触发双轴**（D8）：

```mermaid
flowchart TB
    EXP["LLM 首次探索<br/>Agent 运行轨迹"] --> DIS{"沉淀判定"}
    DIS -->|"确定性可固化"| SCR["脚本 / Hook 资产"]
    DIS -->|"方法论"| PAR["范式资产<br/>写作 / 绘图 / 评估"]
    DIS -->|"流程"| SKL["Skill 资产"]
    EVT["事件总线 pkg/events<br/>analysis.completed / asset.published / …"] -->|"事件触发"| SCR
    TIM["Routine 调度器"] -->|"定时触发"| SCR
    TIM -->|"定时触发"| SKL
```

旗舰例程随 v2 落地为预制 Routine：夜间范式提取、夜间健康巡检、术语册刷新——结果以工单形态进入用户晨间待审列表（GOAL 原则四）。

### 5.6 表面层：MCP 与 IM

```mermaid
sequenceDiagram
    participant CC as 外部 Code Agent
    participant M as MCP Server（Streamable HTTP）
    participant AU as PAT 鉴权
    participant G as Neo4j
    participant PG as PostgreSQL
    CC->>M: initialize（Bearer PAT）
    M->>AU: 校验 token → 解析 owner 资源边界
    CC->>M: tools/call query_call_chain
    M->>G: 结构化子图查询
    G-->>CC: 局部子图快照
    CC->>M: tools/call lexicon_lookup
    M->>PG: 术语册 / 评估结论检索
    PG-->>CC: 术语定义 + 证据引用
```

```mermaid
flowchart LR
    TG["Telegram Bot"] --> AD["渠道 Adapter"]
    SL["Slack App"] --> AD
    WX["微信（后行）"] --> AD
    AD --> BIND["身份绑定<br/>IM 账号 ↔ 平台用户"]
    BIND --> CODY["Cody（surface=im）<br/>统一 Harness"]
    CODY --> RD["出站渲染降级<br/>markdown → 渠道格式"]
    RD --> AD
```

### 5.7 图谱可视化：地图级布局管道

```mermaid
flowchart LR
    KG[("Neo4j 图谱")] --> CD["社区检测<br/>Louvain / Leiden"]
    CD --> CL["社区级布局<br/>全局稳定相对位置"]
    CL --> NL["社区内节点布局"]
    NL --> FZ["坐标固化<br/>写入节点属性"]
    FZ --> FE["前端只读渲染<br/>语义缩放：社区 → 文件 → 符号"]
    INC["增量分析事件"] -.->|"局部重排，全局锚点不变"| NL
```

稳定性承诺的实现要点：社区级位置以全局结构计算并锚定；节点新增 / 删除仅触发所属社区内重排；缩放各级使用同一坐标系的不同聚合粒度，保证视觉锚点跨缩放级别一致。算法选型（社区检测与层内布局的具体算法、超大图分片策略）归详细设计。

---

## 六、数据架构

### 6.1 存储分工

| 存储 | 职责 | v2 变化 |
| --- | --- | --- |
| PostgreSQL（+pgvector +ltree） | 业务真源：用户、资产（统一梯子）、任务队列、会话、记忆、术语册、评估、Routine、Space 元数据 | 新增 memories / lexicon_terms / assessment_* / scripts / runners 等表族；资产公共骨架收敛 |
| Neo4j | 代码知识图谱（事实层）+ 布局坐标 + enrichment 向量 | 新增 layout 属性与 embedding 补写 |
| MinIO | 代码包、CAS blob、产物文件、缩略图 | 不变 |
| Redis | 读穿缓存 | 不变（NoopClient 兜底保留） |

### 6.2 核心实体关系（骨架）

```mermaid
erDiagram
    USERS ||--o{ PROJECTS : "拥有"
    USERS ||--o{ DOCUMENTS : "拥有"
    USERS ||--o{ DIAGRAM_SETS : "拥有"
    USERS ||--o{ PARADIGMS : "拥有"
    USERS ||--o{ SKILLS : "拥有"
    USERS ||--o{ SCRIPTS : "拥有"
    USERS ||--o{ ROUTINES : "拥有"
    USERS ||--o{ MEMORIES : "拥有"
    USERS ||--o{ CONVERSATIONS : "发起"
    PROJECTS ||--o{ JOBS : "触发分析"
    PROJECTS ||--o{ LEXICON_TERMS : "沉淀术语"
    PROJECTS ||--o{ ASSESSMENT_RUNS : "接受评估"
    PROJECTS ||--o{ MEMORIES : "项目级记忆"
    SKILLS ||--o{ ASSESSMENT_RUNS : "作为评估镜头"
    PARADIGMS ||--o{ DOCUMENTS : "指导创作"
    CONVERSATIONS ||--o{ CONVERSATION_MESSAGES : "包含"
```

资产类实体（PROJECTS / DOCUMENTS / DIAGRAM_SETS / PARADIGMS / SKILLS / SCRIPTS / ROUTINES）统一携带三件套：`owner_id` + `visibility(private|public)` + 版本化资产的 `published_version_id` 指针；fork 血缘（`forked_from`）与 reference 指针由 `pkg/assets` 统一语义。图谱侧 schema 维持 ADR 0001 词表不变。

---

## 七、非功能设计（质量基线落地）

| 基线项（GOAL 七） | 落地机制 | 验收形态 |
| --- | --- | --- |
| 容量基准 | ADR 0018 perf 套件扩展：分级负载（项目数 × 并发分析数）压测编排 | 定期性能报告，给出两个上限数字及瓶颈定位 |
| 价值对账基准 | `pkg/benchmark` 双臂 harness：固定理解任务集，图谱臂 vs 文本臂 | token / 调用次数 / 正确率三维对比报告，可对外引用 |
| 增量分析承诺 | `WriteIRIncremental` 既有路径 + 布局局部重排（D10） | 变更后图谱与布局更新延迟指标进入监控 |
| 系统可观测性 | 既有 Prometheus / Grafana + agent trace；新增 Runner、事件总线、产物流水线指标 | `/tasks` 监控页全覆盖：LLM 调用、Session、成败、token、provider 映射 |
| 安全边界 | PAT（MCP）、IM 身份绑定、Runner 出站连接 + 副作用档位、脚本白名单运行时 | 每个新表面落地前完成安全检查清单（P 级附加要求） |

---

## 八、v2 演进路线

排序原则（2026-06-12 三次修订，编号不变）：M0/M1/M2/M4/M7 已闭环。活跃主线收缩为**散件打磨池**。**M5（评估镜头库）取消独立里程碑**——用户决策：评估能力不是不可再分的底层能力，可由既有底座拼装（镜头=skills 表 `target_type=assess` 资产、评估运行=skill 执行×事实层、定期体检=Routine/Hook、报告=文类产物登记），不专门立项，待真实需要时组合实现。**M6（执行底座+IM）、M8（Git 双通道）、M3（MCP+价值对账）全部冻结**——用户决策：此三者属锦上添花的表面/通道能力，基座打磨到位后再做才有价值，冻结直至用户明确启动。每个里程碑的退出判据均为症状级验证，不以「构建通过」替代。

| 里程碑 | 主题 | 内容 | 退出判据（症状级） |
| --- | --- | --- | --- |
| M0 | 地基清尾 | D1 全部收口项 + 技术债 1/5/6/7 清偿 | planner.go 不存在；全 surface 实流走统一循环；代码库无 `'system'` visibility 查询；backfill 退役 |
| M1 | 统一资产内核 | D4（P 级，独立 ADR + 分期迁移） | 全资产类型经同一把梯子完成 publish / fork / reference 实操验证 |
| M2 | 事实层出口与四产物 | D2 enrichment + D3 流水线与术语册 | 上传真实仓库后，图·文·表·册四产物自动产出且双形态可访问；对本仓库 dogfooding 产出术语册 |
| M3 | 机器表面与价值证明 | D6 MCP remote + D12 价值对账 | 外部 Claude Code 经 HTTP MCP 完成一次真实仓库问答；价值对账报告产出首版数字 |
| M4 | 记忆与沉淀 | D5 记忆一等化 + D8 脚本资产与事件总线 | 项目记忆跨会话生效实测；一条事件 hook 与一条夜间例程端到端跑通 |
| M5 | 评估镜头库（已取消独立里程碑，能力由既有底座按需拼装） | D9 | —（不专门立项） |
| M6 | 执行底座与 IM | D7 Runner + 动态分析第二层 + D11 IM | 自托管 Runner 部署一个真实项目 Demo 并回传运行时证据；Telegram 端完成一轮 Cody 对话 |
| M7 | 地图级布局 | D10（依赖 M2 图谱稳定，可与 M3+ 并行） | 同一仓库重复分析两次布局坐标一致；增量变更后全局锚点不漂移 |
| M8 | Git 双通道（置后，可随时提级） | D13：`pkg/scm` GitHub 拉取入 Codeset + 产出推送，源 / 目标解耦，凭证资产化 | 从指定 GitHub 仓库拉取真实项目完成分析；将一份产出推送到另一指定仓库并在 GitHub 侧确认可见 |

里程碑间允许并行（M7 与 M3–M5 无依赖冲突；M8 无上游依赖，可按需提级）；每个里程碑内部仍按「垂直切片」拆任务，遵循仓库强制工作流。

---

## 九、风险与开放问题

| # | 风险 / 开放问题 | 影响 | 应对 |
| --- | --- | --- | --- |
| 1 | D4 资产模型迁移触及全部资产表（P 级） | 数据结构错误波及全站 | 独立 ADR + 分期切片 + 迁移可回滚 + 迁移前后对等断言；无线上用户可一次切换但不豁免验证 |
| 2 | Joern 系语言边数比 Go 高一个数量级（AST 级粒度） | 布局预计算与图谱浏览性能 | 布局管道按社区分片计算；边粒度取舍已有既往决策（暂维持现状），超限时在布局层聚合 |
| 3 | Runner 安全边界（平台派发任务进入用户环境） | 高危副作用 | 出站连接 + owner 身份 + 副作用档位审批；首期任务类型白名单（构建 / 部署 / 只读探针） |
| 4 | 价值对账任务集缺乏 ground truth | 正确率指标可信度 | 沿测试铁律：自洽 + 跨臂对账 + 人工抽检标注小样本，不声称绝对正确 |
| 5 | 脚本资产的任意执行（RCE） | 平台安全 | 第一期仅白名单运行时；任意脚本另立安全 ADR 后开放 |
| 6 | 术语归一质量依赖 LLM | 术语册可信度 | 候选来自事实层证据锚点；册内逐条携带 evidence_refs 可回溯；dogfooding 人工过目作首个质量闭环 |
| 7 | 微信渠道接入政策不确定 | IM 覆盖面 | Telegram / Slack 先行验证网关架构，微信 adapter 解耦后行 |
| 8 | LLM 成本随产物流水线与例程放大 | 运营成本 | 沉淀三分法天然降本（脚本固化重复执行）；token 消耗进可观测基线持续追踪 |

---

## 附：设计决策与 GOAL.md 追溯矩阵

| GOAL.md 条款 | 承接决策 | 落点 |
| --- | --- | --- |
| 原则一（确定性骨架 + LLM 血肉） | D2 | 事实层合同、enrichment 分层 |
| 原则二（双读者） | D3、D6 | 产物双形态强制注册、MCP 工具面 |
| 原则三（一切皆沉淀） | D8 | 脚本资产、事件总线、Routine |
| 原则四（主动与被动结合） | D8 | 预制例程 + 晨间待审 |
| 原则五（术语是人机接口） | D3 | 术语册引擎 |
| 原则六（云原生不绑死云） | D7 | 自托管 Runner 出站架构 |
| 能力一（图文表册 / 三层次 / 地图级 / 量化价值） | D3、D7、D10、D12 | 流水线、Runner、布局管道、双臂 harness |
| 能力二（评估镜头库） | D9 | 蒸馏管线 + AssessmentRun |
| 能力三（范式引导生成 + 执行底座前提） | D7 | 生成验证闭环 |
| 基座（资产北极星 / 记忆 / Harness 与 Cody） | D1、D4、D5 | 单内核、一把梯子、memories 表 |
| 基座 5（代码托管：复用 GitHub，远期自建） | D13 | `pkg/scm` 拉取 / 推送双通道，ScmProvider 留替换位 |
| 表面（Web / MCP / API / IM） | D6、D11 | 双形态 MCP、IM 网关 |
| 非目标 4 / 6 | D11、D2 | 不自建 IM、tree-sitter 不产边 |
| 质量基线全章 | D12 | pkg/benchmark 双轨 |
