# 交付总结与闭环

## 文档信息

- Task ID: 202605200632-unify-skill-set
- 任务分级: P 级（数据库结构变更 + 公共接口变更）
- 日期: 2026-05-20
- 状态: ✅ 已闭环

---

## 第一部分：变更说明

### 1.1 改了什么

把散落在产品各处的五套「能力单元」实现统一为单一的一等实体「技能（Skill）」：

| 原实现 | 形态 | 归并去向 |
| --- | --- | --- |
| `CardDeck` / `card_decks` 表 | 数据库表（6 行） | 表原地改名为 `skills`，成为唯一事实来源 |
| 内置 `Strategy` | Go 硬编码（5 个，与 5 个内置卡组逐字重复） | 删除硬编码，并入 `skills` 表 |
| `SkillDefinition` | 文件式 `skills/*/SKILL.md`（7 个） | 启动时载入并 upsert 进 `skills` 表 |
| legacy `Skill` | YAML（0 实例，死代码） | 删除 |
| 文档抽取 workflow | 硬编码（3 个） | 重写为 `target_type=document` 的技能，并入 `skills` 表 |

顶层导航「分析模板」改造为「SKILL集」（`/skills`），以扁平卡片网格聚合展示全部技能。

### 1.2 为什么这么改

- **概念去重**：分析模板、Agent 卡组、工作流、SKILL.md、文档抽取 agent 在本质上
  都是「可命名、可发现、可复用、可调用的能力单元」。五套实现造成认知负担、
  代码重复（内置 Strategy 与内置卡组逐字重复）、扩展受阻。
- **技能与对象解耦**：文档抽取原先与「文档」对象硬耦合。改写后技能通过 `target_type`
  属性声明「作用于代码集 / 作用于文档」，技能本身是独立、通用、可被任意对象引用的
  一等实体 —— 这是为后续 Phase 3「项目挑选技能 / 自定义 / 发布」预留的抽象基座。
- **单一事实来源**：唯一的 `skills` 表 + 唯一的 `/agent/skills` API，消除多端不一致。

### 1.3 改动的文件

**数据模型与迁移（internal）**

- 新增 `internal/models/skill.go` —— 统一 `Skill` 模型（替代 `card_deck.go`，后者已 `git rm`）
- 修改 `internal/models/agent_session.go` —— `CardDeckID`→`SkillID`、关联改 `Skill`
- 新增 `internal/bootstrap/migrate_card_deck_to_skill.go` —— 表 / 列 / 索引改名迁移
- 新增 `internal/bootstrap/seed_skills.go` —— 三源种子（替代 `seed_card_decks.go`，已 `git rm`）
- 新增 `internal/bootstrap/skill_md.go` —— SKILL.md 解析器（从 `pkg/agent/skill.go` 迁出）
- 修改 `internal/bootstrap/migrate_template_to_diagramset_columns.go` —— 删除改名后失效的 card_decks 语句

**Agent 引擎（pkg/agent）**

- 删除 `pkg/agent/skill.go`、`skill_test.go`
- 改写 `strategy.go`（保留 `Strategy` / `SkillToStrategy`，删内置注册表）、
  `engine.go`（`RunCard`→`RunSkill` 统一入口、`GetStrategy` 改查表）、
  `session.go` / `types.go` / `system_prompt.go`（改名）、
  `engine_test.go` / `engine_recovery_test.go`（测试适配）

**API 层（pkg/api）**

- `pkg/api/agent/handler.go` —— 路由收敛到 `/agent/skills`，删旧 handler，统一 `RunSkill`
- `pkg/api/doccollection/service.go` —— `RunExtraction` / `ListExtractionWorkflows` 改查 `skills` 表
- `pkg/api/doccollection/handler.go` —— 修正过期注释

**前端（web/app）**

- 新增 `(dashboard)/skills/page.tsx` —— 「SKILL集」卡片页
- `(dashboard)/analysis-templates/page.tsx` —— 改为重定向到 `/skills`
- `lib/api.ts`（`CardDeck`→`Skill` 类型 + API 命名空间）、`lib/i18n.tsx`、`top-navbar.tsx`
- `agent-workbench/{page,skills,workflows}/page.tsx`、`codesets/[id]/agent/*`、`codesets/[id]/qa/page.tsx`

**入口**

- `cmd/server/main.go` —— 注册 `MigrateCardDeckToSkill`、`EnsureSystemSkills`

### 1.4 配置 / 接口 / 数据变更

- **数据变更**：`card_decks`→`skills` 表改名；`synthesis_prompt`→`prompt`、
  `agent_sessions.card_deck_id`→`skill_id` 列改名；新增 `target_type`、`config` 等列
  （AutoMigrate 增量，带 DB 默认值，对存量行无损）。
- **接口变更**：技能 API 收敛到 `/api/v1/agent/skills`（GET 列表 / GET `:slug` /
  POST / PUT `:id` / DELETE `:id` / POST `:id/copy` / POST `from-qa`）；
  统一运行入口 `POST /api/v1/projects/:id/agent/run`，body 字段 `skill`；
  请求 / 响应中 `synthesis_prompt`→`prompt`。**这是破坏性接口变更**，前端已同步适配。
- **配置变更**：无新增环境变量 / 部署配置。

### 1.5 回滚预案

见下方「第三部分 · 风险与回滚」。

### 1.6 已知限制

- Phase 3（项目挑选技能 / 自定义 / 发布）未实现，属既定非目标；数据模型已预留
  `visibility` / `owner_id` / `target_type`，不阻断后续。
- 代码内仍保留少量「Deck」内部命名：`SaveSessionAsDeck` / `SaveQAAsDeck` handler、
  路由 `POST /agent/sessions/:id/save-as-deck` 与 `POST /agent/skills/from-qa`。
  这些为「把会话 / 问答存为技能」的内部实现名，不影响数据与对外语义，
  为控制改动面暂留，可在后续清理任务统一收口。
- 文档抽取仍是「针对文档正文的单次 LLM 调用」，未改走 agent loop（既定非目标）。

---

## 第二部分：闭环验收

### 2.1 验收项逐条核对

| ID | 验收项 | 结论 | 证据 |
| --- | --- | --- | --- |
| AC1 | 数据库只剩一张技能表 `skills`，五源归一 | ✅ | `skills` 表 16 行 = 内置 6 + SKILL.md 7 + 文档抽取 3；旧表 / 旧模型 / legacy 已删 |
| AC2 | 文档抽取 3 workflow 成为 `target_type=document` 技能，运行可写回 attachments | ✅ | `structure` 抽取实测 `doc-extraction LLM call success`，结果写入 attachments |
| AC3 | 「分析模板」→「SKILL集」，`/analysis-templates` 重定向到 `/skills` | ✅ | 导航改 `/skills`；旧路由经 `NEXT_REDIRECT` 跳转 |
| AC4 | `/skills` 卡片网格展示全部技能，可筛选 | ✅ | 页面 HTTP 200；分类 chip + 搜索 + target_type 标签 |
| AC5 | 既有功能不回归 | ✅ | strategy / freeform 技能各跑一次均 `success`；agent-workbench 各页类型检查通过 |
| AC6 | `go build` + 前端 `build` 通过；冒烟列表 + 至少一次运行 | ✅ | 见 04-verification.md 一、四、五节 |
| AC7 | P 级附加：回滚、灰度、监控齐备 | ✅ | 见本文第三部分 |

### 2.2 验证证据

完整证据见 `04-verification.md`。关键症状级证据：

- 迁移幂等：`MigrateCardDeckToSkill: card_decks → skills (idempotent)`，多次重启无报错。
- 技能执行：`architecture_review`（strategy）→ `success` 6 步；
  `code_explorer`（freeform）→ `success` 11 步。
- 文档抽取：`doc-extraction LLM call success`，deepseek-v4-flash，909 completion tokens。

### 2.3 验证过程中发现并修复的缺陷

迁移后旧行 UPDATE 把 jsonb 列 `config` 写成空串触发 `SQLSTATE 22P02`。
靠启动日志的 `error` 字段定位，新增 `normalizeSkillJSON` 修复（详见 04-verification.md 三节）。
此为「先有日志证据、再改一行、再复验」的标准调试闭环，非猜测式打补丁。

### 2.4 遗留问题

- 无阻断性遗留。已知限制见 1.6 节，均属既定非目标或可延后的内部命名清理。

### 2.5 上线建议 / 是否可发布

**可发布。** 代码已就绪，迁移幂等无损，三类执行路径症状级验证通过。

### 2.6 后续待办

- Phase 3：技能与项目的持久化绑定、fork 改造、发布到公共集。
- 清理任务：统一收口残留的「Deck」内部命名（`SaveSessionAsDeck` 等）。

---

## 第三部分：P 级附加要求

### 3.1 风险评估

| 风险 | 等级 | 说明与缓解 |
| --- | --- | --- |
| 表 / 列改名导致旧二进制启动即崩 | 中 | 旧版服务进程引用 `card_decks` 会失败。缓解：迁移与新代码同批发布，不混用新旧二进制 |
| 破坏性接口变更打挂前端 | 中 | `/agent/skills` 与 `synthesis_prompt`→`prompt` 为破坏性变更。缓解：前后端同批发布，已整体类型检查 |
| 迁移在大表上耗时 | 低 | `RENAME TABLE/COLUMN/INDEX` 为元数据操作，O(1)，与行数无关 |
| 种子 upsert 写坏 jsonb | 低 | 已修复并加 `normalizeSkillJSON` 防御；启动日志已无告警 |
| 存量 `agent_sessions` 外键失配 | 低 | `card_deck_id`→`skill_id` 为列改名，外键关系与数据完整保留 |

### 3.2 回滚方案

本次为表 / 列改名，回滚须代码与数据库一起回退：

1. **代码回滚**：`git revert` 本任务提交，重新构建 `server` / `worker` / `frontend` 镜像。
2. **数据库回滚**（旧代码依赖 `card_decks`）：
   ```sql
   ALTER TABLE skills RENAME TO card_decks;
   ALTER TABLE card_decks RENAME COLUMN prompt TO synthesis_prompt;
   ALTER TABLE agent_sessions RENAME COLUMN skill_id TO card_deck_id;
   ALTER INDEX idx_skills_slug       RENAME TO idx_card_decks_slug;
   ALTER INDEX idx_skills_category   RENAME TO idx_card_decks_category;
   ALTER INDEX idx_skills_visibility RENAME TO idx_card_decks_visibility;
   ALTER INDEX idx_skills_status     RENAME TO idx_card_decks_status;
   ALTER INDEX idx_agent_sessions_skill_id RENAME TO idx_agent_sessions_card_deck_id;
   ```
   新增的 `target_type` / `config` 等列对旧代码无害，可保留不删。
3. **数据兼容性**：迁移为原地改名、不丢行不改值，回滚后旧数据完整可用；
   迁移后由 SKILL.md / 文档抽取新种入的技能行，回滚后会成为旧代码不识别的多余行，
   不影响旧功能，可按需手工清理。
4. **回滚顺序**：先停服务 → 执行上述 SQL → 部署旧镜像。

### 3.3 灰度 / 分批发布建议

- 本变更**强耦合，不可半灰度**：迁移、后端、前端必须同批发布，
  不允许新旧二进制同时连同一数据库。
- 建议发布顺序：停旧服务 → 部署新 `server`（启动即跑迁移）→ 部署 `worker` →
  部署 `frontend` → 冒烟。
- 发布前对 `card_decks` 表（或整库）做一次快照备份，作为回滚兜底。
- 低峰期发布；迁移本身亚秒级，停机窗口主要由镜像替换决定。

### 3.4 监控观察点

发布后 30 分钟重点观察：

- **启动日志**：必须出现 `MigrateCardDeckToSkill: ... (idempotent)` 与
  `Server listening`；**不得**出现 `Failed to refresh/seed system skill`、
  `SQLSTATE 22P02`、`relation "card_decks" does not exist`。
- **技能列表**：`GET /api/v1/agent/skills` 返回数 ≥ 16，HTTP 200。
- **技能执行**：抽样观察 `agent_sessions` 终态，`success` 占比不低于发布前基线；
  关注是否出现 `skill not found`。
- **文档抽取**：日志关键字 `doc-extraction LLM call success` 正常出现，
  无持续 `falling back to stub`。
- **前端**：`/skills` 200、`/analysis-templates` 跳转正常，无 4xx/5xx 突增。
- **回滚阈值**：若启动迁移报错、或技能列表为空、或 `success` 率显著掉落，
  立即按 3.2 回滚。
