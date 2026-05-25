# 01 需求分析 —— Draw V3：Agent 化 + 弹性 UI + Diagram Sets 向量化

## 文档信息

- Task ID: 202605172145-draw-v3-agent-redesign
- 任务等级: A 级（功能开发 + 多文件改动 + 触及 Agent 框架 / 后端数据库）
- 日期: 2026-05-17
- 分支: feat/draw-v3-agent-redesign
- 状态: 草案（待评审）

## 1. 需求背景

Draw V2 在 2026-05-17 完成 Phase 0-5 收官，落地 6 引擎统一模块（Mermaid / PlantUML / Graphviz / D2 / Excalidraw / Draw.io）、24 个 MCP 工具、23 个内置模板和服务端 PlantUML 渲染。架构层面「源码 = Single Source of Truth + 双向绑定 + 防环路」的范式已经成立。

但在产品形态层面仍有显著缺口：

1. **UI 与交互**：三栏布局固定宽度，中部画布被两侧固定栏挤压；视觉风格未与 code-scalpel 其它模块（VSCode 风暗色 Activity Bar）统一，且与社区领先的 AI 绘图工具相比缺乏现代感。
2. **AI 仅会「接续生成」**：当前 `/api/draw/chat` 是纯流式 completion，没有工具调用、没有外部上下文引用、没有「专职 agent」概念，本质上和 ChatGPT 粘贴源码无区别。无法做到「按需检索」「按已分析项目自动生成图」「按已有图集风格延续」。
3. **Diagram Sets 是静态硬编码**：23 模板均为代码常量，无标签、无缩略、无向量、无后端持久化、无 LLM 参与的自动分类。新增模板要改代码，检索只能字符串包含。模板规模一旦上百，整个模块即不可用。
4. **与 code-scalpel 主体能力的脱节**：项目里已经投入了大量工程在 `pkg/agent`（ReAct + Skill + Tool Registry + 多 provider）、`pkg/rag`（Neo4j 向量 + 混合检索）、`pkg/analyzer` + `pkg/graph`（AST / IR / 调用图）等模块，但 Draw V2 完全没有把这些资产串起来，导致 Draw 在整个产品里像一座孤岛。

本次升级（命名为 **Draw V3**）的核心动机是：**把 Draw 从「AI 辅助的纯绘图工具」提升为「项目知识可感知、可检索、可复用风格的专职绘图 Agent」**，同时彻底重做 UI 让中部画布拿回应有的空间。

## 2. 目标与非目标

### 2.1 目标（本次必须达成）

- **G1 UI 弹性化**：三栏可拖拽 + 单击折叠 + 全屏模式，中部画布默认占比 ≥ 50%。
- **G2 视觉与交互升级**：在保留 code-scalpel 暗色主题骨架的前提下，吸收参考开源仓库 `smart-excalidraw-next` 中适用于多引擎场景的设计：Chat / Code / Canvas 三件套整合、图表类型选择器、流式边收边渲染、多 LLM 配置切换。
- **G3 Draw Agent 化**：基于 `pkg/agent.Skill` 脚手架新建一个名为 `DrawAgent` 的专职 agent，拥有独立的多版本 system prompt（按引擎拆分 + 公共抽象层）、独立的工具集（≥ 8 个 tool，覆盖引擎切换、模板检索、项目引用、图生成、图编辑、图解释、风格继承），可被前端 AIChat 调用、也可被 MCP route 暴露给外部 IDE。
- **G4 @ 引用机制**：Chat 框内支持 `@project:` / `@symbol:` / `@file:` / `@diagram:` 四类引用，前端自动补全，后端解析后注入 Agent 上下文。
- **G5 Diagram Sets 向量化**：
  - 数据模型新增 `tags[]`、`thumbnail`、`embedding`、`source_kind`、`author` 等字段；持久化至 PostgreSQL（迁移）。
  - 新增「LLM 闲时自动打标 + 自动文本摘要 + 自动 embedding」后台 worker（接入现有 `pkg/worker` / `pkg/queue`）。
  - 两路向量检索：**内容逻辑匹配**（基于 description + tags + intent）与**风格匹配**（基于 source DSL 风格特征向量）。
  - 前端模板抽屉支持手动打标、检索、按相似度排序。

### 2.2 非目标（本次明确不做）

- 不引入新的画布引擎（保留现有 6 个）。
- 不替换 Neo4j / PostgreSQL；不引入 pgvector 之外的第三方向量库（最终方案是否启用 pgvector 在 03 文档中决定）。
- 不实现协同编辑、不实现移动端响应式（移动端在后续 Phase 解决）。
- 不实现「AI 直接修改用户已存图」（即不让 Agent 写回到 Diagram Sets 数据库，只允许检索 + 读 + 生成新图）。
- 不打包发布桌面版 / 浏览器扩展。
- 不替换或重写 `pkg/agent` 框架本身（仅作为消费者注册一个新 Skill）。
- 本任务**只交付 01 / 02 / 03 + 调研专题**，不动一行业务代码，验证与交付（04 / 05）随实现 PR 一起落地。

## 3. 输入输出

### 3.1 输入

- 用户在 Chat 中的自然语言描述（含 @ 引用 token）
- 用户在 EngineSelector 中选定的目标引擎
- 用户在 ChartType 下拉中选定的图表类型（或 `auto`）
- 用户通过 ProjectSidebar 选定的「当前项目」（来自 `useDrawProject`）
- 后端可达：`pkg/analyzer` 已分析的项目、`pkg/graph` 知识图谱、Diagram Sets 向量库

### 3.2 输出

- 画布上即时渲染的图表（SVG / canvas）
- Monaco 编辑器中可见 / 可手改的引擎源码
- AIChat 中回显的 agent 步骤摘要（thought / tool_call / tool_result）
- 一次完整对话可被存入「画布历史」（IndexedDB，本地）
- 若用户主动收藏，则升级为 Diagram Sets 条目（PostgreSQL 持久化）

## 4. 影响范围

| 层 | 受影响位置 | 影响类型 |
| --- | --- | --- |
| 前端 | `web/app/src/app/(dashboard)/draw/_v2/*` | **整体重组**至 `_v3/`，`_v2/` 标记 deprecated 但保留 |
| 前端 | `web/app/src/app/(dashboard)/draw/page.tsx` dispatcher | 新增 V3 分支，V2 / Legacy 保留为回退 |
| 前端 | `web/app/src/components/templates/template-list.tsx` | 增加向量检索 + 标签过滤 + 缩略图 |
| 前端 | 新增 `web/app/src/components/diagram-sets/` | 模板管理 UI |
| 后端 | `web/app/src/app/api/draw/chat/route.ts` | 由直接 `streamText` 改为 **调用 Go 后端 DrawAgent endpoint** 的代理（V3 分支） |
| 后端 | 新增 `pkg/agent/skills/draw/` | DrawAgent Skill + 工具实现 |
| 后端 | 新增 `pkg/diagramsets/` | Diagram Sets domain（model / repo / service / indexer） |
| 数据库 | PostgreSQL | 新增 `diagram_sets` / `diagram_tags` / `diagram_embeddings` 等表；视方案决定是否启用 `pgvector` |
| 配置 | `.env` | 可能新增：`DRAW_AGENT_MAX_TOOL_LOOPS` / `DIAGRAMSETS_INDEX_INTERVAL` / `EMBEDDING_MODEL` 等 |
| Worker | `pkg/worker` | 新增「diagramset_index」job type |
| MCP | `web/app/src/app/api/draw/mcp/route.ts` | 工具集由 24 增至约 32（含新增 retrieve_template / explain_diagram 等） |
| 文档 | `docs/agents/domain.md` 等 | 视情补充 |

## 5. 约束条件

- **C1 兼容性**：V2 入口（`?engine=v2` 或 `?engine=legacy`）必须继续可用；任何 V3 失败应能一键回退。
- **C2 隐私 / 凭证**：DrawAgent 调用 LLM 必须复用现有 `pkg/agent/provider_registry` 凭证读取链；严禁在 commit 中出现明文 key（参见 memory 中 `feedback_llm_creds_handling`）。
- **C3 IP / 许可证**：参考仓库 `smart-excalidraw-next` 在 README 声明 MIT 但仓库无 LICENSE 文件。**默认采取「设计与结构参考、代码自主重写」策略**；若必须字面复用某文件（如 `optimizeArrows.js` / `json-repair.js`），需在文件头注明 `// Adapted from smart-excalidraw-next (MIT) — https://github.com/liujuntao123/smart-excalidraw-next` 并在 `THIRD_PARTY_NOTICES.md`（若不存在则新建）追加署名。
- **C4 文档语言**：所有落盘文档使用新加坡中文（AGENTS.md 文档语言规则）。
- **C5 工作流**：遵守 AGENTS.md 强制工作流，本任务暂不进入「代码改动」阶段。
- **C6 渲染负载**：Diagram Sets 索引必须走「闲时 worker」，不得阻塞用户主请求；embedding 接口失败需有退避与跳过策略，不得让前端列表打不开。
- **C7 LLM 自动打标的可控性**：自动打标产生的 tags 必须与人工 tags 区分（如 `auto:flowchart` vs `user:product`），用户可一键清理 / 重新生成 / 锁定某条不再自动覆盖。
- **C8 不破坏 Neo4j 现状**：Diagram Sets 与 code-graph 是不同对象域，不应直接共享 Neo4j 节点；首选独立 PostgreSQL 表 + pgvector，避免污染知识图谱。

## 6. 风险点

| 编号 | 风险 | 级别 | 缓解策略 |
| --- | --- | --- | --- |
| R1 | 参考仓库与线上演示站不同源（演示站是作者新建闭源 SPA），照搬演示站 UI 不可行 | 高 | 在 02 / 03 文档中明确说明；视觉风格采取「以 code-scalpel 主题为底 + 借鉴功能性布局」折中路线 |
| R2 | 自动打标质量低 → 误导检索 | 中 | tags 区分 auto / user 命名空间；前端展示明确标识；提供锁定机制 |
| R3 | embedding 调用配额 / 故障 → worker 堆积 | 中 | 设置 max-retry 与 backoff；统一通过 `pkg/queue` 死信队列 |
| R4 | DrawAgent 工具循环超步导致响应过长 | 中 | 加 `DRAW_AGENT_MAX_TOOL_LOOPS`（默认 6）+ 客户端心跳超时 |
| R5 | @ 引用解析歧义（如 `@symbol:foo` 在多包同名） | 中 | 解析失败时回退到歧义候选列表，让 agent 在下一轮挑选 |
| R6 | V2 / V3 双轨期维护成本 | 中 | 明确 V2 进入「维护模式」，仅修严重 bug；新功能仅在 V3 开发；3 个月后评估下线 |
| R7 | pgvector 引入带来运维负担（部署脚本 / 镜像变化） | 低-中 | 03 文档中给出「现阶段不强依赖 pgvector，可降级到 bytea 存储 + 应用层 cosine」的分级方案 |
| R8 | 多 provider 凭证 UI 与现有 `.api_key` 文件格式（memory 中已记录）冲突 | 中 | 在前端管理 UI 中**只读暴露**当前激活 provider，敏感凭证仍由 shell / env 提供 |

## 7. 验收标准

| 编号 | 标准 | 验证方式（在 04 阶段细化） |
| --- | --- | --- |
| A1 | 三栏可独立拖拽、可折叠、画布默认占比 ≥ 50% | 浏览器拖拽 + 截图对比 |
| A2 | 视觉与 code-scalpel 主体一致 + Light / Dark 主题切换正常 | Chromium 截图，深浅切换 ≥ 3 处关键页面 |
| A3 | `@project:` / `@symbol:Foo` / `@file:path.go` / `@diagram:tmpl-001` 解析成功并被 Agent 引用 | Chat 中可见 agent 引用了对应实体 |
| A4 | DrawAgent 一次对话内能用工具 ≥ 1 次（如 retrieve_template / get_project_symbol） | 后端日志中可见 tool_use 事件 |
| A5 | 至少 1 个引擎走通：自然语言 → agent 检索模板 → agent 生成源码 → 画布渲染 | 全程录屏 + smoke 脚本 |
| A6 | 闲时 worker 对 ≥ 50 个模板成功生成 auto-tag + embedding，可在前端按「风格相似」和「内容相似」两路检索 | 后台 job 日志 + 前端检索 demo |
| A7 | 一键回退到 V2 仍可用 | 访问 `/draw?engine=v2` 通过 |
| A8 | 所有交付文档完成（01 / 02 / 03 + 调研专题 + commands.md），04 / 05 文档在实施 PR 中补全 | Git 树中可见 |
