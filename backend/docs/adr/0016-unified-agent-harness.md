---
status: accepted
date: 2026-06-03
---

# 统一 Agent Harness——单一 tool-use 循环 + 全轨迹会话存储 + contextmanager（对标 Claude Code）

起因：真实对话暴露 Cody 跨轮失忆（画了图却否认画过）。诊断（[task 202606030517](../../agentic/tasks/202606030517-cody-conversation-memory/)）确认根因是 `pkg/agent/loop.go` 每轮空起 `messages`、从不回放历史；全表面审计发现 Cody/Ask/Draw 三处同病。经 /grill-with-docs + 对标 Claude Code 2.1.88 源码（规格见 task 内 `cc-context-port-spec.md`），决定不止修 bug，而是按 CC 真路把 agent 执行收敛成一套统一 harness。承接 ADR 0014（引擎 skill）、0015（对话 Composer 的 registry 模式）。

## 决策（grill Q1–Q6 定）

### 一、统一会话存储（Q1=B）
取代现状散落持久化（Cody→`AdvisorMessage`、Draw→仅前端、Ask→无）。新建**通用 `Conversation`/`Message` 存储**，全站一个会话真源。代价：要迁移 `AdvisorMessage`、把 Draw 会话搬服务端、给 Ask 建持久化——一次大一统。**被拒 (A) 纯变换层**（各表面各管持久化）：眼前轻，但真源分散、长期无会话中心。

### 二、全轨迹保真（Q2=b，CC 级）
`Message` 存**结构化 content blocks**——含 `text` / `tool_use` / `tool_result`，**保留 tool_use↔tool_result 配对**（Anthropic 顺序约束）。可精确 resume agent 循环、审计完整工具轨迹。**硬约束：windowing/压缩绝不可把 tool_use 与其 tool_result 切散。** 被拒 (a) 仅对话级（role+文本）：够修失忆但非 CC 级、不可 future-proof 成可 resume 长程 agent。

### 三、一个流式 tool-use 循环 + 一切皆 tool（Q3=X）
**收敛靶 = 现有「流式原生 tool-use」路径**（`loop.go:RunFreeForm` 按模型能力已默认走它；DeepSeek 支持 streaming+function-calling）。`runPlannerBased` 仅作"模型不支持 tool_use"的 **legacy 兜底**，(X) 的新能力不往其上建。**Draw 的画图、QA 的查图谱重建模成循环里的 tool**（`generate_diagram`/`modify_diagram`/`query_graph` …）。被拒 (Y) 只统一存储+contextmanager：更快但执行仍分散，非 CC 真路。**CC 之所以"一个循环"成立，靠的就是"一切能力皆 tool"——本决策据此。**

### 四、UI 保留、后端收敛、按表面注入 tool 集（Q4）
"一个循环" ≠ "一个界面"。draw/doc/QA/codeset/Cody 各富 UI **全保留**；收敛的是其 **AI 后端**——都路由进同一循环，每个表面**注入"这里能用哪些 tool + 挂哪些上下文"**。这与 ADR 0015 的 **composer registry 完美对称**：registry 现注入"能 @ 哪些资源 / 能 / 哪些命令"，(X) 后自然延伸为注入"能用哪些 tool"。被拒"向更少表面收拢/废弃专用工作台"。

### 五、会话身份 = CC 模型 + surface 轴（Q5/Q6）
**全盘照搬 CC**：会话 = `sessionId`(UUID)；消息成**树**(`parentUuid`)、`leafUuid` = 当前 tip、`forkSession` 分叉、子 agent = **sidechain**(`isSidechain`/`agentId`)。**唯一差异点**：CC 单 surface、scope 只有「项目/cwd」一轴；本产品多 surface，故在其上**加一个 surface 维度**——会话 scope = `{surface, entity_id?, user}`（Cody=global surface 无实体；draw=surface 'draw'+diagram 实体…）。各表面保留自己的会话历史列表；**跨表面上下文靠 ADR 0015 的 `@` 引用 / 页面感知默认引用流过去，不靠并线程。**

### 六、contextmanager 移植 CC（Q3 衍生）
新建 `pkg/agent/contextmanager`，分阶段移植 CC 上下文管理（规格见 `cc-context-port-spec.md`）：
- **Phase 1**：token 预算窗口（4:3 估算、阈值≈窗口−33k、保留最近/丢最旧，**截断点不切散 tool 配对**）+ 历史回放。**这步即修好失忆**。
- **Phase 2**：全量压缩（Haiku 出 9 段式摘要 + `compact boundary` marker 落库，resume 从 boundary 起）。
- **Phase 3**：prompt cache 断点（system/tools/历史前缀 `cache_control`，压缩后重置 lineage）。

### 七、迁移 = strangler-fig，核心先行（Q5=P）
绝不 big-bang。顺序：
1. **Step 0（核心）**：建统一 `Conversation`/`Message` 全轨迹 store + `contextmanager` Phase 1 + 把**流式循环改成 store-backed**（读历史/写轨迹）。Cody+Ask 已在此循环 → **当场拿到记忆，headline 失忆修好**。
2. **Step 1**：Draw 画图重建模为 tool，draw AIChat 路由进统一循环（注入 draw tool 集 + diagram 实体 scope）；旧 `drawchat` 路径留到验证后 cutover。
3. **Step 2**：QA 重建模为 `query_graph` tool，路由进统一循环；旧 `rag/agent_qa` 留到 cutover。
4. **Step 3+**：contextmanager Phase 2/3；退役 bespoke 循环；`AdvisorMessage` 数据迁入统一 store。

### 八、并行度 / 派发计划（worktree subagent）
依赖图决定并行边界——能并的尽量并行派 subagent，主控 review+merge：

- **Step 0（核心,基本串行）**：是所有后续的地基,不宜大拆并行。内部可两段：**0a** `Conversation`/`Message` 模型 + store API（冻结接口）→ 完成后 **0b** `contextmanager` Phase 1 与 **0c** 流式循环 store-backed **可并行**两个 subagent（对着 0a 冻结的 store 接口各做）。0a 是它俩的前置。
- **Step 1（Draw-as-tool）∥ Step 2（QA-as-tool）= 完全并行**：二者代码不相交（`drawchat`/draw tools vs `rag`/graph tools），都只依赖 Step 0 的"store-backed 循环 + tool 注入"机制。**Step 0 一落地,即并行派两个 worktree subagent 同时做**,各自旧路径留到 cutover。这是本 arc 最大的并行收益。
- **Step 3**：contextmanager **Phase 2(压缩) ∥ Phase 3(cache)** 可并行（不同关注点）；"退役 bespoke 循环 + `AdvisorMessage` 数据迁移"依赖 Step 1/2 cutover 完成,故串在其后。
- **跨切独立项**：ADR 0015 遗留的 `/` 列表分组+排序（改 `components/composer/MentionPopover`）与本 arc **完全不相交**,可任意时刻并行派一个 subagent 顺手清掉。

派发纪律（沿用本仓既有做法）：worktree subagent 只 type-check/`go build`/`go test`，**绝不碰 docker/live**；主控冻结接口契约后再 fan-out,负责 review（重点:全轨迹 tool 配对完整性、scope 正确、不回归已 land 的 composer 四切片）+ merge + live `frontend-verify`。

### 九、Tool vs Skill 边界（Q7，对标 CC，消除 §三"一切皆 tool"的歧义）
两个**正交的层**,不是竞品:

- **Tool（工具）= primitive、带 schema、代码执行**的原子能力,ReAct 循环里模型直接 call 的单位。`generate_diagram_source`/`modify_diagram_source`/`query_graph`/读文件/查复杂度…。**§三「(X) 一切皆 tool」指的是:所有表面的 primitive 能力统一收敛到这一层**,不是说 skill 消失。
- **Skill（技能）= 打包的 playbook** = `prompt`(方法论) + `allowed_tools`(对 tool registry 的**白名单子集**,`["*"]`=全部) + `steps`/`execution_mode`。**自己不执行**;它**圈定一轮/一会话**——注入 prompt + 把 registry 过滤到其 allowed_tools,然后模型用 **tool** 完成。`/蒸馏`、`architecture_review`、引擎 skill、DrawAgent skill 都是 skill。

**现状已半成**:`loop.go:163` 已按 `skill.allowed_tools` 过滤 tool registry;`drawtools` 是 tool、由 DrawAgent skill 的 allowed_tools 白名单管可见性。→ Skill 是 tool 之上的 playbook 层,分层已在。

**口径自洽**:ADR 0015「`/` 来源 = Skill」+ 本 ADR「能力 = tool」一致——`/` 调 **skill(playbook)**,循环执行 **tool(primitive)**,skill 驱动模型 call tool。与 ADR 0014 吻合:引擎 skill / 图范式 = **skill 层**(怎么画好),`generate_diagram` = **tool 层**(画的动作)。

**Skill 工具（progressive disclosure，Q7=采纳；2026-06-03 已实现）**:模型可在**循环中途自主**判断该用某 skill、按需把其 playbook 拉进上下文。已落地 `list_skills`（复用 `ListSkillsFiltered` 返精简元数据 slug/name/description）+ `use_skill(slug)`（取 skill 渲染 playbook=prompt+steps+推荐工具作 tool_result）两个只读 tool，注册进统一 registry（Cody 全量可见），与前置选 skill（arm-the-turn / RunSkill）正交并存（一行没动 skill_allowed_tools）；owner 可见性 fail-closed（ActorUserIDFromContext）。advisor 系统提示加一句 ambient nudge（专项任务先 list_skills 再 use_skill）补发现性。

**渐进式披露的形态(诚实记录) + 未来"捆绑文件"扩展路径**:
- 我们的 Skill = **DB 配方**（`skills` 表的 `prompt` + `steps`(JSON) + `allowed_tools`，自包含文本/JSON），**没有捆绑文件层**。CC 的 Skill = **目录**（`SKILL.md` + 脚本/参考/模板/资产），SKILL.md 引用这些文件、用到才加载。
- 故我们的披露是**两级**:level-1 `list_skills`（元数据，且是 **pull** 非 CC 的 ambient 注入）→ level-2 `use_skill`（完整 playbook 按需）。**无 CC 的 level-3**（捆绑资源懒加载），因 DB 配方无文件层。
- **未来若 skill 扩充脚本/文件**（level-3 扩展路径，前向兼容,届时再建）:① 资产存储——复用既有 CAS/MinIO（同 codeset Space 文件 / 图缩略图）或建 `skill_files` 表,按 skill id 挂;② `use_skill` 的返回**追加一份文件清单(name+描述,不含正文)**——保持渐进式披露;③ 新增只读 tool `read_skill_file(slug, path)` 按需懒加载单个文件正文(真 level-3);④ 脚本执行走既有 shell/exec tool 或 skill 作用域 runner（带权限/审计）。当前 `use_skill` 返回 playbook 的形态**不阻塞**该扩展——届时加 manifest 字段 + read_skill_file tool 即可,无需重构。
- **v1 边界**:`use_skill` 只拉 playbook 指令进上下文,**不动态放宽/收紧 live tool 集**（循环中途整组扩权绕过回合起始安全白名单,与安全模型冲突;留作带审计的独立 follow-up）。

### 十、零功能损失原则 + 标准重构(2026-06-03 用户硬性要求,贯穿全 arc)
本次大改动**不允许丢任何功能**。旧路径(bespoke drawchat / rag.AgentQAPipeline / 散落持久化 …)有的能力,新统一路径**必须等价迁移/重构到位**,且实现要**优雅、标准重构**——不许"优雅降级"糊弄、不许七拼八凑勉强能跑。

**强制推论**:
- **对等才许 cutover**:任何 surface 从旧路切到新路(Draw 的 unifiedEnabled、QA 的 UNIFIED_QA_ENABLED)**之前,新路必须与旧路功能完全对等**(逐项核对);达不到对等不许切。strangler 的旧路保留期 = 补齐对等的窗口。
- **不接受"已知 gap / graceful degradation"当借口**:如 QA 的 graph edges(旧路从 `GetSubgraphByEntityIDs` 取)、pipeline 面板(旧路有执行链)——这些是**必须等价迁移的功能**,新路要正经实现(edges 同样去取子图、pipeline 从统一循环真实 step+计时正经合成),不能留缺。
- **退役旧路径(Step 5)前**:逐项验证新路已覆盖旧路全部行为。
- **实现质量**:类型安全、复用既有类型(如面板构造 type-switch 在 `neo4jclient` 的 `PackageSummary`/`CypherQueryResult` 等具体类型上,而非 re-parse 截断字符串),单测用真实类型形状而非合成形状。

## 影响
- 后端：新增 `internal/models` 的 `Conversation`/`Message`（全轨迹 schema + surface/entity scope + parentUuid 树）；`pkg/agent/contextmanager` 新包；`loop.go` 流式路径 store-backed；各 surface 入口注入 tool 集 + scope。
- 迁移：`AdvisorMessage`→统一 store；Draw 会话前端→服务端；Ask 补持久化。
- 复用：ADR 0015 registry 模式（延伸到 tool 集注入）、`@` 机制（跨表面上下文）。
- 词表：CONTEXT.md 新增「统一 Agent Harness」簇。

## 风险 / 回滚
- 大 arc，靠 strangler 分步：每 Step 旧路径保留至新路 live 验证 cutover，可逐步回滚。
- 全轨迹 + 压缩的 tool 配对约束是主要正确性风险 → contextmanager 须有"配对完整性"单测。
- DeepSeek function-calling 稳定性决定 (X) 成色；若原生 tool_use 不稳，planner 兜底仍在。

## 落地状态与收尾（2026-06-04，arc 收口）

**已落地 + live 验证（全部 merged 到 main 并部署）**：

| 模块 | 状态 | live 证据 |
| --- | --- | --- |
| Step 0：`Conversation`/`Message` 全轨迹 store（jsonb ContentBlock + `GetOrCreateConversationByID` 1:1 身份 + `LoadHistory` 恢复 tool_use↔tool_result 配对） | ✅ | — |
| contextmanager Phase 1 预算窗口 / Phase 2 Haiku 压缩 + compact boundary / Phase 3 prompt cache | ✅ | 单测 97%；配对完整性单测在 |
| 一个流式 native tool-use 循环 + per-surface 工具白名单注入 | ✅ | — |
| Cody/Draw/Ask/QA 跨轮记忆（修"每轮空起 messages 不回放"失忆 bug） | ✅ | Cody「73」复述、Draw 改图、Ask「zod/v4/core」、QA 跨轮复述 |
| Draw cutover（`unifiedEnabled` gate）+ save_diagram（存 Bucket） | ✅ | 画图改图 + 存「fuckyou」live 通 |
| QA cutover（`UNIFIED_QA_ENABLED`）+ hybrid_retrieve（复用 rag.HybridRetriever 语义检索，零降级）+ 五面板 type-safe 构造 + graph edges/pipeline 等价迁移 | ✅ | nodes/edges 非空、答案命中 |
| QA 效率收敛（surface=qa 专属引导 + 12 步预算，44→10 工具调用，质量不降） | ✅ | ZodObject 答案准确 |
| use_skill/list_skills 渐进式披露 tool + advisor ambient nudge（§九 Q7） | ✅ | Cody 自调 list_skills |
| Step 6 AdvisorMessage 渐进收口（6a 读切统一 store + 6b 回填 + 6c 停双写改单写） | ✅ | advisor_messages 零新增、历史从统一 store 读回、跨轮记忆在 |

**收尾 follow-up（2026-06-04 用户授权「都做掉」后逐项完成 + live 验证）**：

1. ✅ **AdvisorConversation 头行迁移**（step 7）：会话列表/标题/删除切到统一 `Conversation`（surface=cody，`UpsertConversationHead` 维护标题+recency，`BackfillCodyConversationTitles` 回填历史空标题），旧表头仍 dual-write（回滚安全）。live 验证列表 0 空标题、排序/get/delete 对等。
2. ✅ **drop `advisor_messages` 表**（step 5/2）：coverage 校验 0 缺口后 `DROP TABLE IF EXISTS`（幂等 bootstrap），删 GetConversation 旧表 fallback，从 AutoMigrate 移除。AdvisorMessage struct 保留作展示 DTO。live 验证表已删、历史从统一 store 正常读。
3. ✅ **退役旧 bespoke 路**（step 5）：Draw `provider.Complete()` 单发路删（Run 永远 runUnified，prompt 组装抽 `buildDrawSystemPrompt` 保 paradigm 测试覆盖）；QA `rag.AgentQAPipeline` 删净（统一循环为流式 QA 唯一路，非流式转 `askQuestionCypherOnly`），仅留 `QAEvent`/`QAEventCallback` 共享类型。live 验证 Draw/QA 均正常、零降级（非流式 QA 现真产 .cypher = 升级）。
4. ✅ **use_skill 动态收窄 allowed_tools**（§九 follow-up）：`liveToolScope` 交集收窄（只收窄不扩权 + 控制工具恒留 + `*` no-op + 审计日志），dispatchTool `allows()` 兜底。live 验证 before47→after8、ignored=[]、安全边界单测锁定。
5. ✅ **owner 预渲染缩略图可 serve**（关联 task 202606040955）：缩略图代理 `OptionalAuth`（有 token owner-scoped、无 token builtin-only、坏 token 401、authed 响应 private cache），前端 authed-blob `<img>`。live 验证 4 鉴权场景 + 4 owner 卡走 blob img + console 0。

**唯一剩余（按设计保留，非遗漏）**：`advisor_conversations` 头表仍 dual-write 保留作回滚安全网，其 drop 留下一周期（确认无回退需求后）。

**结论**：ADR 0016 核心决策（§一–§十）+ 全部收尾 follow-up 落地、live 验证、零功能降级。本 arc 正式收口。
