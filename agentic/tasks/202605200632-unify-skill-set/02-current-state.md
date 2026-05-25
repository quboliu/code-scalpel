# 02 现状分析 — 技能能力单元的散落实现

## 文档信息

- Task ID: 202605200632-unify-skill-set
- 日期: 2026-05-20

## 一、五套「能力单元」实现现状

| # | 实现 | 存储 | 实例数 | 定义位置 | 执行入口 |
| --- | --- | --- | --- | --- | --- |
| 1 | `CardDeck` | 数据库 `card_decks` | 6 内置 + 用户自建 | `internal/models/card_deck.go` | `engine.RunCard` |
| 2 | 内置 `Strategy` | Go 硬编码 | 5 | `pkg/agent/strategy.go:30-37` | `GetStrategy` → `Analyze` |
| 3 | `SkillDefinition` | 文件 `skills/*/SKILL.md` | 7 | `pkg/agent/skill.go:38-47` | `engine.RunSkill` |
| 4 | legacy `Skill` | YAML 文件 | 0（仅类型定义） | `pkg/agent/skill.go:194-205` | `GetStrategy` fallback |
| 5 | `ExtractionWorkflowInfo` | Go 硬编码 | 3 | `pkg/api/doccollection/service.go:143-200` | 直连 LLM（非 agent 引擎） |

### 关键事实：内置 Strategy 与内置 CardDeck 完全重复

`pkg/agent/strategy.go` 的 5 个 `architectureReviewStrategy()` 等构造函数，
与 `internal/bootstrap/seed_card_decks.go::builtinCardDecks()` 的前 5 个卡组，
**slug、description、steps、synthesis_prompt 逐字相同**。即内置 Strategy 是
内置 CardDeck 的纯重复定义，无独立价值。

### 关键事实：freeform 与 strategy 的 prompt 流转不一致

- `RunSkill`（SkillDefinition）：把 `skill.Prompt` 注入 `options["skill_prompt"]`，
  freeform 执行器据此构建角色 system prompt（`skill_prompt.go`
  `buildCustomPromptSection`）。
- `RunCard` freeform 模式：仅传 `allowedTools` 给 `executeFreeFormFiltered`，
  **不注入任何 deck 自带 prompt**。即目前 freeform 卡组没有角色 prompt 能力，
  角色 prompt 能力只存在于 SkillDefinition 一侧。

> 设计含义：把 SkillDefinition 折叠进技能表后，freeform 模式必须把技能的
> prompt 字段注入 `options["skill_prompt"]`，否则 7 个文件式技能会丢失角色定义。

## 二、数据模型

### `CardDeck`（`internal/models/card_deck.go:11-74`）

核心字段：`slug` / `name` / `description` / `category`（analysis|generation|
custom）/ `execution_mode`（strategy|freeform）/ `allowed_tools`（jsonb）/
`steps`（jsonb StrategyStep[]）/ `synthesis_prompt` / `output_format`
（markdown_report|artifact）/ `diagram_set_id` / `model_provider` /
`model_name` / `visibility`（system|public|private）/ `owner_id` /
`status`（active|draft|archived）/ `icon` / `color`。

### 外键引用

全仓仅 `AgentSession.CardDeckID`（`internal/models/agent_session.go:50-51`）
一处外键引用 `card_decks`。引用面极窄，迁移风险可控。

### `SkillDefinition`（`pkg/agent/skill.go:38-47`）

字段：`slug` / `name` / `description` / `allowed_tools` / `category` /
`icon` / `color` / `prompt`（SKILL.md 正文，即 system prompt）。
与 CardDeck freeform 形态几乎一一对应，仅 `prompt` ↔ `synthesis_prompt` 命名不同。

## 三、迁移机制

- 建表：GORM `AutoMigrate`，`cmd/server/main.go:93-124` 列举所有 model。
- 改表（重命名 / 索引）：`internal/bootstrap` 下写迁移助手，在 `AutoMigrate`
  **之前**调用。既有先例：
  - `MigrateTemplateColumnsToDiagramSet()` —— 重命名列。
  - `RenameTemplateCategoriesTable()` —— 重命名表。
  - `DropLegacyTemplateTables()` —— 删表。
- 内置数据 seed：`EnsureSystemCardDecks(db)`（`seed_card_decks.go:19-52`），
  `cmd/server/main.go:171` 调用；策略为「slug 已存在则跳过，否则 Create」。

## 四、调用链

```
strategy 技能：
  POST /projects/:id/agent/run {card_deck: slug}
    → handler.RunCard → engine.RunCard
    → CardDeckToStrategy → executeCardStrategy（逐步执行工具）
    → Synthesizer.Synthesize（synthesis_prompt + 步骤输出 → 报告）

freeform 技能（SkillDefinition）：
  POST /projects/:id/agent/skill {skill: slug}
    → handler.RunSkill → engine.RunSkill
    → skillRegistry.Get(slug) → options[skill_prompt/skill_allowed_tools]
    → executeFreeForm（agent loop 自主决策）

内置 strategy（旧入口）：
  POST /projects/:id/agent/analyze → GetStrategy(name)（读 builtinStrategies map）
```

## 五、API 现状（`pkg/api/agent/handler.go`）

技能相关端点分散在三组：

- `/agent/card-decks`（GET 列表 / GET :slug / POST / PUT :id / DELETE :id /
  POST :id/copy / POST from-qa）
- `/agent/strategies`（GET 列表 / GET :name）
- `/agent/skills`（GET 列表 / GET :slug）
- 运行：`/projects/:id/agent/run`（卡组）、`/projects/:id/agent/skill`
  （SkillDefinition）、`/projects/:id/agent/analyze`（内置 strategy）

## 六、前端现状

- 顶层导航 `top-navbar.tsx:49`：`/analysis-templates`，文案
  `t('layout.analysisTemplates')` = 「分析模板」。
- `/analysis-templates/page.tsx`：调 `api.agent.listCardDecks()`，按 category
  过滤 + 搜索，grid 卡片展示。
- `/agent-workbench/skills/page.tsx`：调 `api.agent.listSkills()`。
- `/agent-workbench/workflows/page.tsx`：调 `api.agent.strategies()` +
  `listCardDecks()`（过滤 strategy 模式）+ `documents.listExtractionWorkflows()`。
- 「文档集」对标参考（`doc-collections/page.tsx`）：扁平视图，无文件夹层级，
  默认 collection 由后端惰性创建并对用户隐藏，仅按 tag 组织。

## 七、已知问题

1. 同一抽象 5 套实现、3 组 API、5+ 个名字，认知与维护成本高。
2. 内置 Strategy 与内置 CardDeck 逐字重复，改一处须同步改两处。
3. legacy `Skill` / `SkillLoader` / `loadedSkills` 为无生产实例的死代码。
4. SkillDefinition 走内存 registry，无法被用户增删改、无法持久化。
5. freeform 卡组无角色 prompt 能力，与 SkillDefinition 能力不对等。
