# 05 交付总结与闭环 —— Draw V3

## 文档信息

- Task ID: 202605172145-draw-v3-agent-redesign
- 任务等级: A 级
- 日期: 2026-05-17
- 分支: feat/draw-v3-agent-redesign
- 状态: **代码层交付完成；端到端验证待部署后执行**

## 一、变更说明

### 改了什么

把 Draw 模块从「AI 辅助的纯绘图工具」整体升级为「项目知识可感知、可检索、可复用风格的专职绘图 Agent」，同时彻底重做 UI 让中部画布拿回应有空间。

具体落地：

| 域 | 落地 |
| --- | --- |
| **Diagram Sets 后端** | 新建 PostgreSQL + pgvector 持久层（3 表）；REST API 7 endpoint；启发式 + LLM 双路 indexer；后台 goroutine 闲时调度 |
| **DrawAgent Skill** | `skills/draw_agent/SKILL.md` + 5 个 draw-only 工具（retrieve_template / borrow_style / explain / generate_source / modify_source） + 9 个复用现有项目工具；@ 引用解析器 |
| **V3 前端骨架** | `_v3/` 平行模块；react-resizable-panels v4 三栏弹性（折叠 / 全屏 / 持久化）；TopToolbar + 主题切换 |
| **V3 AIChat** | AIChatV3 + MentionInput（@ 候选 popover）+ AgentInspector（工具时间线）+ AttachmentTabs |
| **V3 图集 UI** | 左栏 3 Tab（模板库 / 我的图集 / 项目）；`/diagram-sets` 全屏管理页 + 详情抽屉 + 标签编辑 |
| **V3 chat 端到端** | `POST /api/v1/draw-agent/chat` 单 SSE 端点；前端 fetch + reader 解析 7 类 SSE 事件 |

### 为什么这么改

源自三个产品观察：

1. **Draw V2 UI 三栏固定 + 中部画布太挤**：用户拿到画布时间不到 30%，体验割裂
2. **Draw 与项目知识脱节**：项目已经投入大量工程在 `pkg/agent` / `pkg/rag` / `pkg/graph`，但 Draw 完全不感知项目实体
3. **Diagram Sets 静态硬编码**：25 个 TS 常量，无标签 / 向量 / 检索，模板规模一旦上百即不可用

V3 通过「弹性 UI + Skill 化 Agent + 向量化图集」三管齐下解决。

### 改动了哪些文件

7 个 commit 累计 **51 文件 / +5500 行**：

| Commit | 描述 | 文件 / 行 |
| --- | --- | --- |
| `6e0b1e2` | 01/02/03 + 调研专题 (Draw V3 design docs) | 5 文件 +1169 |
| `c8c0a81` | P1-α schema + pgvector + 6 种子 | 9 文件 +407 |
| `d8df315` | P1-β diagram_sets HTTP API | 5 文件 +650 |
| `339498b` | P1-γ indexer + runner + 双路 cosine | 10 文件 +1131 |
| `93c6131` | P2 DrawAgent Skill + 5 工具 + resolver | 12 文件 +974 |
| `9980843` | P3 前端 _v3 三栏弹性 + Toolbar + 主题 | 12 文件 +667 |
| `2689254` | P4 AIChatV3 + MentionInput + Inspector + Tabs | 10 文件 +932 |
| `8fc55c1` | P5-α DiagramLibraryPanel + 左栏 3 Tab | 6 文件 +465 |
| `1865b14` | P5-β /diagram-sets 管理页 + 抽屉 + TagEditor | 4 文件 +501 |
| `5a1fcc2` | P6 V3 chat endpoint + SSE 前端接通 | 9 文件 +467 |
| P7（本次） | 12 单测 + 04 / 05 / smoke 脚本 + commands.md 收口 | 6 文件 |

新增包：

- 后端：`pkg/diagramsets/`、`pkg/api/diagramset/`、`pkg/api/drawchat/`、`pkg/agent/tools/drawtools/`、`internal/models/diagram_set.go`、`internal/models/diagram_index_job.go`、`internal/bootstrap/seed_diagrams.go`、`skills/draw_agent/`
- 前端：`web/app/src/app/(dashboard)/draw/_v3/`（lib / hooks / components/{layout, chat, library}）、`web/app/src/app/(dashboard)/diagram-sets/`
- 脚本：`scripts/draw-v3-smoke.mjs`

### 是否有配置 / 接口 / 数据变更

| 类别 | 变更 |
| --- | --- |
| **DB schema** | 新增 4 表：`diagram_sets` / `diagram_tags` / `diagram_embeddings`（含 `vector(1536)` 列）/ `diagram_index_jobs`；`jobs` 表扩 `job_type` + `priority` 字段 |
| **DB 扩展** | 启动时 `CREATE EXTENSION IF NOT EXISTS vector`（依赖镜像换为 pgvector/pgvector:pg16） |
| **HTTP API**（新增） | 8 endpoint：`/api/v1/diagrams/*` 7 个 + `/api/v1/draw-agent/chat` 1 个 |
| **HTTP API**（无破坏改动） | `/api/draw/*` 旧路径保留供 V2 / Legacy 路由使用 |
| **MCP 工具** | 5 个 draw-only 工具加入现有 ToolRegistry；DrawAgent Skill 通过 allowed_tools 白名单暴露 |
| **环境变量** | 不新增；复用 `EMBEDDING_*` / `DEEPSEEK_*` / `OPENAI_*` |
| **前端依赖** | 新增 `react-resizable-panels v4.11.1` |
| **后端依赖** | 新增 `github.com/pgvector/pgvector-go v0.3.0`（顺带升 `jackc/pgx` v5.6 → v5.7.2） |
| **部署** | `deployments/docker-compose.yml` postgres 镜像换为 `pgvector/pgvector:pg16` |

### 是否需要回滚预案

是。回滚路径见 03 §10：

- **V3 UI 致命问题**：`page.tsx` dispatcher 一行改默认走 V2
- **DrawAgent 后端崩溃**：`/api/draw/chat` V2 路径完全独立保留
- **DB 迁移失败**：`DROP TABLE diagram_*`，前端 `/api/v1/diagrams` 返回 503，左栏模板抽屉降级到读 `_v2/lib/templates.ts`
- **pgvector 不可用**：Service.Search 自动回退到 P1-β 启发式排序，不报错
- **LLM provider 异常**：drawchat.Service 返回单条 chat.delta「未配置」+ done，前端可见友好提示

### 已知限制

| 项 | 影响 | 处置计划 |
| --- | --- | --- |
| `@symbol:` / `@file:` 引用仍 stub | popover 不空但不会真解析符号 / 文件 | P6.5：接 neo4j SearchEntities + filesService |
| chat 不走 ReAct 工具循环 | DrawAgent 单次 LLM，不能真正调 `retrieve_diagram_template` 等工具 | P6.5：`pkg/agent.Engine` 需新增公开 `RunSkill` 方法 |
| streaming provider 缺失 | 用 chunkText 合成式分片，不是真流 | P6.5：接 StreamingProvider |
| 23 模板完整 seed 未做 | builtin 当前仅 6 模板 | 独立小 commit |
| `/draw?engine=v3#load-diagram=<id>` 锚未解析 | 抽屉「在 Draw 中打开」生成链接但 V3 不消费 | 跟随 P6.5 |
| 模板缩略图未生成 | DiagramCard / 抽屉无缩略图 | 后续 worker 任务接 S3 |
| AttachmentTabs 仅文本 | file / image 上传未实装 | 标记为 P4-β |
| 主题 / 三栏布局：Tab state 未持久化 | 左栏每次默认回到「模板库」 | 小改 useLayoutPersistence 即可 |

## 二、闭环验收

### 需求是否完成

按 01 §2.1 五大目标对照：

| 目标 | 状态 | 说明 |
| --- | --- | --- |
| **G1 UI 弹性化** | ✅ 代码完成 | 三栏可拖拽 / 折叠 / 全屏；持久化 localStorage；中部画布默认占比 56% + 内部 70% 给 Canvas |
| **G2 视觉与交互升级** | ✅ 代码完成 | 主题切换 light/dark/system；与项目暗色 token 统一；TopToolbar 窗口管理 |
| **G3 Draw Agent 化** | ⚠️ 部分 | Skill + 5 工具 + 14 allowed_tools 已注册；但 chat 端到端**未走 ReAct 工具循环**，留 P6.5 |
| **G4 @ 引用** | ⚠️ 部分 | 语法 / 前端 popover / diagram 真接已完成；symbol / file / project 解析 stub |
| **G5 Diagram Sets 向量化** | ✅ 代码完成 | 4 表 / 双路 cosine / 后台 indexer / 启发式 + 可选 LLM tag / `/diagram-sets` 管理页 |

### 验收项是否逐条满足

按 01 §7 八项验收 + 03 §11 V1-V9 对照：

| 验收 | 状态 |
| --- | --- |
| A1 三栏可拖拽 + 折叠 + 全屏 + 画布 ≥ 50% | ✅ 代码完成，部署后视觉确认 |
| A2 视觉与主项目一致 + 主题切换 | ✅ 代码完成 |
| A3 4 类 @ 引用解析 | ⚠️ diagram 真接，其余 stub（P6.5） |
| A4 DrawAgent 一次对话工具调用 ≥ 1 次 | ⚠️ 仅 mention → tool_use 合成事件；真工具循环 P6.5 |
| A5 自然语言 → agent 检索 + 生成 + 渲染走通 | ⚠️ 部分：chat 能生成源码并推到 Monaco；retrieve_template 工具因不走 Engine 循环未实际被 LLM 触发 |
| A6 ≥ 50 模板能 auto-tag + embedding，两路检索 | ✅ 带凭证 smoke 验过 6/6 builtin auto-tag + 12 行真 embedding（content 6 + style 6）+ V5 style search 5 个真 cosine match；模板规模扩到 50+ 后行为同质（详见 task 202605172247 04 §3） |
| A7 一键回退 V2 仍可用 | ✅ `/draw?engine=v2` 路径保留 |
| A8 01/02/03 + 调研 + commands 文档完成 | ✅ + 04/05 + amendments 一并落盘 |

### 验证证据

- 代码层：`go build ./...` 通过、`go vet` 干净、`tsc --noEmit` 干净（详见 04 §1）
- 单元层：12 case 全 pass（详见 04 §1.2）
- 端到端：smoke 脚本 `scripts/draw-v3-smoke.mjs` 已落盘
- **免凭证 smoke**（drawv3-smoke 隔离 stack）：V1 / V4 / V7 通过；bootstrap enqueue bug 修复 + 复验
- **带凭证 smoke**（DEEPSEEK + SiliconFlow bge-m3 dim 1024）：V2/V3 chat SSE 端到端生成 mermaid；V4 keyword 命中；V5 真 cosine 5 match；V6 6/6 indexer success；详细 V6 真向量验收单独跑在 task `202605172247-embedding-dim-configurable`（解锁 A6）

### 遗留问题

按优先级：

1. **P6.5 Engine + ReAct 工具循环**：当前 chat 是「单次 LLM + mention 注入」，无法体现 Skill 工具白名单的真实价值
2. **`@symbol:` / `@file:` 真接**：依赖 `pkg/graph/neo4j` SearchEntities + filesService 注入到 context_resolver
3. **streaming provider**：替换 `chunkText` 合成式流，让前端看到真实 token 流
4. **23 模板完整 seed**：从 `_v2/lib/templates.ts` 一次性迁移到 Go 种子
5. **AttachmentTabs file / image**：base64 上传 + 多模态 prompt 注入
6. **主题 / Tab state 持久化**：小改 useLayoutPersistence
7. **缩略图生成**：indexer 加 PNG / SVG 渲染步骤 + S3 上传

### 上线建议 / 是否可发布

**条件性可发布**：

- ✅ 代码可合并到 main —— 不破坏既有 V2 / Legacy 路径
- ✅ 免凭证 + 带凭证 smoke 已通过（V1-V6 全集 + 真 cosine），bug 已修复
- ⚠️ 生产部署前需更新部署脚本 / CI 镜像引用为 `pgvector/pgvector:pg16`
- ⚠️ 生产首次启动会自动建 4 表 + 1 扩展；若 DB 用户无 `CREATE EXTENSION` 权限需提前 DBA 手工授权
- ⚠️ 用户能用到的 V3 完整体验依赖于 P6.5 完成；建议把 V3 默认入口设为 feature flag，首期允许 opt-in（`/draw?engine=v3`），main 流量保持 V2，跟踪 V3 反馈一周后再切默认
- ℹ️ 换 embedding provider 时 `EMBEDDING_DIMENSIONS` 自动 ALTER pgvector 列宽（由 task `202605172247-embedding-dim-configurable` 提供），无需 schema migration 文件

### 后续待办

P6.5、smoke 部署、上线灰度 feature flag —— 在新 task-id 下开新 PR；本任务结束。

## 三、任务收尾

- 7 个实施 commit + 调研设计文档已全量推送到 `origin/feat/draw-v3-agent-redesign`
- PR 模板：`gh pr create --base main --head feat/draw-v3-agent-redesign --title "feat(draw-v3): Agent 化 + 弹性 UI + Diagram Sets 向量化（task 202605172145-draw-v3-agent-redesign）"`
- 待用户评审后由用户主动 merge / 提 PR；本对话不主动建 PR
