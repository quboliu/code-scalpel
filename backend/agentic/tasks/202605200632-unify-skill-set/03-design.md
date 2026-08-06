# 03 方案设计 — 技能模型统一与「SKILL集」

## 文档信息

- Task ID: 202605200632-unify-skill-set
- 任务级别: P 级
- 日期: 2026-05-20

## 一、候选方案对比

| 方案 | 描述 | 优点 | 缺点 |
| --- | --- | --- | --- |
| A 纯前端聚合 | 不动后端，前端 fan-out 多个 API 聚合展示 | 风险最低 | 后端仍 5 套散落，未达「数据模型统一」目标 |
| B 仅统一数据不改名 | 四源归一进 `card_decks`，但表 / 模型仍叫 CardDeck | 迁移风险较低 | 模型名仍是 CardDeck，命名混乱未解决 |
| **C 统一 + 改名（选用）** | 四源归一，表 `card_decks`→`skills`、模型 `CardDeck`→`Skill`、列 `synthesis_prompt`→`prompt`、外键 `card_deck_id`→`skill_id` | 概念彻底收口，模型名即「技能」 | 改动面最大，但 Go / TS 静态类型，遗漏由编译器兜底 |

用户已明确选「一步到位含后端数据模型统一」，故选方案 **C**。改名的churn 绝大
部分由 Go 编译器与 TS 类型检查兜底；真正的运行时风险只集中在 3 条 `ALTER TABLE`，
而仓库已有同类迁移助手先例，风险可控。

## 二、最终方案

### 2.1 统一技能表 `skills`

`card_decks` 表 → 重命名为 `skills`；模型 `CardDeck` → `Skill`。

字段变更：

- `synthesis_prompt` → `prompt`（重命名）：统一语义为「技能的 prompt 内容」。
  strategy 模式下作为报告合成 prompt（行为不变）；freeform 模式下作为 agent
  角色 system prompt（新增能力，对齐原 SkillDefinition）；文档抽取技能下作为
  单次 LLM 调用的 system prompt。
- 新增 `target_type`（varchar，默认 `codeset`）：声明技能的作用对象类型 ——
  `codeset`（作用于代码项目，走 agent 引擎）/ `document`（作用于文档，走文档
  抽取内核）。这是「技能与对象解耦」的关键字段，亦为 Phase 3 的对象绑定铺路。
- 新增 `config`（jsonb，默认 `{}`）：通用扩展位，存放 target_type 专属元数据
  （如文档技能的 `output_shape`），避免给统一表加专用列。
- 其余字段保持不变。`category` 取值扩展约定：`analysis` / `generation` /
  `exploration` / `custom`。

`target_type` / `config` 为新增列，GORM AutoMigrate 自动增列，无需手写迁移。

外键：`agent_sessions.card_deck_id` → `skill_id`，模型 `AgentSession.CardDeckID`
→ `SkillID`、`CardDeck` 关联 → `Skill`。

### 2.2 五源归一策略

| 源 | 处理 |
| --- | --- |
| `CardDeck`（DB） | 原地升级为 `Skill`，数据通过表重命名平滑保留 |
| 内置 `Strategy`（Go） | 删除 `builtinStrategies` map 与 5 个构造函数；内置 strategy 技能本就由 `EnsureSystemCardDecks` seed 进表，已是事实来源 |
| `SkillDefinition`（SKILL.md） | `SKILL.md` 保留为「内置 freeform 技能」的作者源格式；bootstrap 时解析 `skills/*/SKILL.md` upsert 为 `execution_mode=freeform`、`visibility=system` 的技能行。内存 `SkillRegistry` 删除 |
| legacy `Skill`（YAML） | 删除类型 `Skill` / `SkillLoader` / `loadedSkills` / `getLoadedSkill` 死代码 |
| `ExtractionWorkflowInfo` | 定义并入 `skills` 表（`target_type=document`）；执行内核保留，改为从表加载。详见 §2.7 |

### 2.3 内置技能 seed：`EnsureSystemSkills`

`EnsureSystemCardDecks` → 改名 `EnsureSystemSkills`，职责扩展为：

1. seed 6 个内置 strategy / generation 技能（沿用 `builtinCardDecks()` 内容，
   改名 `builtinSkills()`）。
2. 新增：调用 `LoadSkillsFromDir("skills")` 解析 7 个 `SKILL.md`，映射为
   `execution_mode=freeform`、`visibility=system`、`prompt`=SKILL.md 正文、
   `allowed_tools`=frontmatter、`steps='[]'` 的技能行并 upsert。
3. upsert 策略对 system 技能改为「存在则按源更新 name/description/prompt/
   allowed_tools/steps/icon/color，不存在则创建」——使 SKILL.md 与 Go 内置定义
   成为可重复同步的事实源（用户自建技能 `visibility!=system` 不受影响）。

### 2.4 执行链路统一

- `RunCard` + `RunSkill` 合并为单一 `RunSkill(ctx, projectID, userID, skill *Skill, inputJSON, options)`：
  - `execution_mode=strategy` → `executeCardStrategy`（逻辑不变）。
  - `execution_mode=freeform` → `executeFreeFormFiltered`，**新增**把
    `skill.Prompt` 注入 `options["skill_prompt"]`（对齐原 SkillDefinition 行为）。
- `GetStrategy` / `ListStrategies` → 改为从 `skills` 表读取（system +
  strategy 模式）。`Analyze` 端点据此继续可用。
- 引擎删除 `skillRegistry` 字段、`ListSkillDefinitions` / `GetSkillDefinition`。

### 2.5 API 统一

技能 CRUD 统一到 `/agent/skills`：

| 新端点 | 方法 | 说明 |
| --- | --- | --- |
| `/agent/skills` | GET | 列出全部技能（含来源、模式、分类） |
| `/agent/skills/:slug` | GET | 单个技能 |
| `/agent/skills` | POST | 创建用户技能 |
| `/agent/skills/:id` | PUT | 更新（system 技能只读） |
| `/agent/skills/:id` | DELETE | 归档 |
| `/agent/skills/:id/copy` | POST | fork |
| `/projects/:id/agent/run` | POST | 运行技能（入参技能 slug，strategy/freeform 自适应） |

兼容：旧路由 `/agent/card-decks/*`、`/agent/strategies/*`、`/projects/:id/agent/skill`
保留一个发布周期作为 alias，转发到新 handler；前端在本任务内全部切到新端点。
旧 `/agent/analyze` 保持不变。

### 2.6 前端「SKILL集」

- 新增顶层路由 `/skills`，页面对标 `doc-collections`：扁平卡片网格 + 顶部
  分类 / 来源筛选 chips，无文件夹层级。
- 卡片展示：name / icon / category 徽章 / 执行模式徽章（流程式 / 自主式）/
  description / 步骤数或工具数 / system|私有 徽章。
- 数据源：`api.agent.listSkills()`（统一技能）+
  `api.documents.listExtractionWorkflows()`（只读「文档技能」分类）。
- 导航：`top-navbar.tsx` 的 `/analysis-templates` 项改为 `/skills`，文案
  `t('layout.skills')` = 「SKILL集」。
- `/analysis-templates` 路由保留并 server-side 重定向到 `/skills`（沿用
  `graph-templates` 既有先例）。
- `agent-workbench` 的 skills / workflows 子页改读统一 `api.agent.listSkills()`，
  结构不变（作为「运行 / 管理」工作台保留）。

### 2.7 文档抽取技能重写

文档抽取的 3 个 workflow（structure / format / reasoning）按「技能是独立实体、
作用对象是属性」的原则重写：

1. 定义入表：seed 为 `skills` 表 3 行，`target_type=document`、
   `execution_mode=freeform`、`visibility=system`、`prompt`= 原
   `extractionSystemPrompt(type)` 内容、`config={"output_shape":[...]}`。
   slug 沿用 `structure` / `format` / `reasoning`（与 attachment 存储键一致，
   不破坏历史文档数据）。
2. 列表改造：`doccollection.Service.ListExtractionWorkflows()` 改为查
   `skills` 表（`target_type=document AND status=active`）映射为 DTO，
   不再硬编码。
3. 执行改造：`RunExtraction` 改为按 type(slug) 从 `skills` 表加载技能，
   用 `skill.Prompt` 作为 system prompt；单次 LLM 调用的执行内核不变。
4. 文档编辑页「运行 agent」与 `/document-extraction-workflows` 端点保持，
   数据来源由硬编码改为技能表。

由此，文档抽取不再是与「文档」硬耦合的特例类型，而是技能表里声明
`target_type=document` 的普通技能；「绑定到文档」退化为一个属性。

## 三、变更点清单

### 数据库 / 模型

1. `internal/bootstrap/`：新增迁移助手 `MigrateCardDeckToSkill()` —— 幂等执行
   `ALTER TABLE card_decks RENAME TO skills`、
   `ALTER TABLE skills RENAME COLUMN synthesis_prompt TO prompt`、
   `ALTER TABLE agent_sessions RENAME COLUMN card_deck_id TO skill_id`。
   在 `AutoMigrate` 之前调用。
2. `internal/models/card_deck.go` → `skill.go`：`CardDeck`→`Skill`，
   `SynthesisPrompt`→`Prompt`，新增 `TargetType` / `Config` 字段，
   `TableName()` 返回 `"skills"`，常量 `CardDeck*`→`Skill*`。
3. `internal/models/agent_session.go`：`CardDeckID`→`SkillID`、关联改名。
4. `cmd/server/main.go`：AutoMigrate 列表 `&models.CardDeck{}`→`&models.Skill{}`；
   迁移助手接入；`EnsureSystemCardDecks`→`EnsureSystemSkills`。

### 后端 agent

5. `internal/bootstrap/seed_card_decks.go` → `seed_skills.go`：
   `EnsureSystemSkills` + `builtinSkills()` + SKILL.md 加载 + 文档抽取技能 seed。
6. `pkg/agent/strategy.go`：删除 `builtinStrategies` 及 5 个构造函数、
   `loadedSkills` / `RegisterLoadedSkills` / `getLoadedSkill`；
   `GetStrategy` / `ListStrategies` 改为查库。
7. `pkg/agent/skill.go`：删除 legacy `Skill` / `SkillLoader` / `SkillRegistry`；
   保留 `SkillDefinition` + `LoadSkillsFromDir` / `parseSkillFile` /
   `splitFrontmatter` 作为 SKILL.md→技能行的 seed 解析器。
8. `pkg/agent/engine.go`：删 `skillRegistry`；`RunCard`/`RunSkill` 合并；
   freeform 注入 `skill_prompt`；删 `ListSkillDefinitions`/`GetSkillDefinition`。
9. `pkg/agent/session.go` 等：`CardDeck*` 符号全量改名 `Skill*`。

### 后端 API

10. `pkg/api/agent/handler.go`：路由收敛到 `/agent/skills`；旧路由设 alias；
    handler 内 `CardDeck` 符号改名；`ListStrategies`/`GetStrategy` 走库。

### 文档抽取（doccollection）

11. `pkg/api/doccollection/service.go`：`ListExtractionWorkflows` 改为查
    `skills` 表（`target_type=document`）；`RunExtraction` 改为从表加载技能
    `prompt` 作 system prompt；单次 LLM 调用执行内核不变。
12. 文档抽取 3 个技能定义并入 `EnsureSystemSkills` seed。

### 前端

13. 新增 `web/app/src/app/(dashboard)/skills/page.tsx`。
14. `web/app/src/app/(dashboard)/analysis-templates/page.tsx` → 重定向。
15. `top-navbar.tsx`、`lib/i18n.tsx`（新增 `layout.skills`）。
16. `lib/api.ts`：`agent` 命名空间端点收敛；`CardDeck` 类型→`Skill`。
17. `agent-workbench` skills/workflows 子页、`codesets/[id]/agent/*` 调用点改名。

## 四、数据结构变更

| 对象 | 变更 | 方式 |
| --- | --- | --- |
| 表 `card_decks` | 重命名为 `skills` | 迁移助手 `ALTER TABLE` |
| 列 `synthesis_prompt` | 重命名为 `prompt` | 迁移助手 `ALTER TABLE` |
| 列 `agent_sessions.card_deck_id` | 重命名为 `skill_id` | 迁移助手 `ALTER TABLE` |
| 列 `skills.target_type` | 新增（varchar，默认 `codeset`） | AutoMigrate 自动增列 |
| 列 `skills.config` | 新增（jsonb，默认 `{}`） | AutoMigrate 自动增列 |

重命名不动数据行；新增列对存量行取默认值。无删除列、无数据内容变更 ——
数据 0 丢失。

## 五、接口变更

- 技能 CRUD 由 3 组端点收敛为 `/agent/skills` 一组。旧端点保留 alias 一个周期。
- API 仅本产品 SPA 消费，前后端原子更新，无外部破坏。

## 六、兼容性影响

- 数据：表 / 列 / 外键重命名不动数据行，0 丢失；`AgentSession` 历史会话的
  `skill_id` 指向不变。
- SKILL.md 7 个文件式技能：首次启动由 `EnsureSystemSkills` seed 入库，slug 不变，
  原 `/agent/skills` GET 的消费者（agent-workbench skills 页）改读统一接口。
- 用户自建卡组（`visibility=private/public`）：表重命名后原样保留，不被 seed 覆盖。

## 七、回滚方案

1. 代码：`git revert` 本任务 commit。
2. 数据库（若已迁移）：执行逆向 SQL ——
   `ALTER TABLE skills RENAME TO card_decks`、
   `ALTER TABLE card_decks RENAME COLUMN prompt TO synthesis_prompt`、
   `ALTER TABLE agent_sessions RENAME COLUMN skill_id TO card_deck_id`。
3. 迁移助手设计为幂等且双向可判定（按表 / 列是否存在决定执行），revert 后旧代码
   的 `EnsureSystemCardDecks` 可在 `card_decks` 上正常工作。
4. 回滚验证：旧 server 镜像启动 → `/agent/card-decks` 返回 200、技能数 ≥ 6。

## 八、风险评估（P 级附加）

| 风险 | 等级 | 缓解 |
| --- | --- | --- |
| `ALTER TABLE RENAME` 失败致启动崩溃 | 高 | 迁移助手幂等，先判存在性；失败仅 `slog.Error` 不 `os.Exit`，保留人工介入窗口；备份 DB volume |
| 外键列重命名遗漏致 AgentSession 写入失败 | 中 | 重命名在 AutoMigrate 前；`go build` + 启动后冒烟建会话 |
| 内置 Strategy 删除后 `Analyze` 失效 | 中 | `GetStrategy` 改查库并保留单测；冒烟跑一次 analyze |
| SKILL.md→技能行字段映射语义错位 | 中 | freeform 注入 `skill_prompt` 已在 02 验证；冒烟跑一次 freeform 技能确认角色 prompt 生效 |
| 文档抽取执行路径改造致「运行 agent」回归 | 中 | slug 沿用 structure/format/reasoning，attachment 键不变；冒烟从文档编辑页跑一次抽取，确认 attachments 写回 |
| 改名遗漏 | 低 | Go / TS 静态类型，编译器全量兜底 |
| agent-workbench 子页回归 | 低 | 子页改读统一接口后逐页冒烟 |

## 九、灰度 / 分批发布建议（P 级附加）

- 本项目为单实例自托管部署（docker-compose），无多副本灰度条件。
- 采用「分批构建 + 数据库快照」替代灰度：
  1. 发布前 `docker compose` 停服，对 PostgreSQL volume 做快照 / `pg_dump`。
  2. 先重建并启动 server，确认迁移助手日志与 `/agent/skills` 健康，再放流量。
  3. 留旧 server 镜像 tag 以便快速回滚。
- 代码层面按 `03` 变更点清单的「数据库→后端→API→前端」顺序提交，每层
  `go build` / `npm run build` 通过再进入下一层。

## 十、监控观察点（P 级附加）

- 启动日志：`MigrateCardDeckToSkill` 是否打印「已重命名 / 已是新结构（跳过）」；
  `EnsureSystemSkills` 是否打印 seed 条数（应 ≥ 13 = 6 内置 + 7 SKILL.md）。
- `/agent/skills` GET 响应技能总数与分类分布。
- 首次运行 strategy 技能与 freeform 技能各一次：会话 `status` 终态为
  `completed`、产出报告非空。
- PostgreSQL：`\d skills`、`\d agent_sessions` 确认列名；`SELECT count(*)`
  确认行数与迁移前一致。

## 十一、验证方案

见 `04-verification.md`。要点：`go build ./...` + `go vet`；前端
`npm run build`；docker 重建；启动迁移日志核对；`/agent/skills` 列表；
strategy + freeform 技能各跑一次（症状级验证）；`/skills` 页面卡片渲染。
