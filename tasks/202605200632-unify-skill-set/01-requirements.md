# 01 需求分析 — 技能模型统一与「SKILL集」顶层入口

## 文档信息

- Task ID: 202605200632-unify-skill-set
- 任务级别: P 级（数据库结构变更 + 公共接口变更）
- 日期: 2026-05-20

## 需求背景

经过四轮产品讨论确认：产品中「可命名、可发现、可调用的能力单元」这个抽象，
目前散落成 5 套并存实现、2 种存储后端、5+ 个名字（分析模板 / Agent 卡组 /
工作流 / skill / strategy）。

五套实现：

1. `CardDeck` / `card_decks` 表（数据库，6 个内置 + 用户自建）。
2. 内置 `Strategy`（`pkg/agent/strategy.go` Go 硬编码，5 个，与内置卡组逐字重复）。
3. 文件式 `SkillDefinition`（`skills/*/SKILL.md`，7 个）。
4. legacy `Skill`（`pkg/agent/skill.go` 底部，YAML 文件式，0 个生产实例）。
5. 文档抽取 workflow `ExtractionWorkflowInfo`（`pkg/api/doccollection`，硬编码 3 个）。

用户要求「一步到位」统一后端数据模型，并把顶层菜单「分析模板」改造成一个类似
「文档集」的卡片式入口（命名定为「SKILL集」），把所有技能以卡片形式聚拢展示。

## 目标

1. 后端：以单一数据库表作为所有「技能」的唯一事实来源，吸收内置 Strategy、
   文件式 SkillDefinition、legacy Skill、文档抽取 workflow 四套散落实现。
2. 文档抽取 workflow 以独立技能形式重写：其定义并入技能表，通过 `target_type`
   属性声明「作用对象为文档」，与「文档」对象本身解耦 —— 技能是独立、通用的
   一等实体，「作用于文档 / 作用于代码集」只是它的一个属性。
3. 顶层导航：「分析模板」入口改名为「SKILL集」，路由迁移到 `/skills`。
4. 新建「SKILL集」页：扁平卡片网格（对标「文档集」的扁平、按属性筛选形态），
   聚合展示全部技能。
5. 清理：删除 legacy Skill 死代码、内置 Strategy 重复定义、内存态 SkillRegistry。

## 非目标

1. 不实现「把技能添加到具体项目 / 发布技能到公共集 / fork 改造」的完整闭环
   （用户明确表示「后续再考虑」，列为后续 Phase 3）。但数据模型须为其预留
   空间（`visibility` / `owner_id` / `target_type` 已具备），不得阻断。
2. 不改写文档抽取的执行内核（针对文档正文的单次 LLM 调用）。本次只把其**定义**
   从硬编码迁入技能表、执行路径改为从表加载技能；不强制其改走 agent loop。
3. 不实现技能与具体对象（项目 / 文档）的持久化绑定关系表 —— 当前 `target_type`
   足以表达「该技能适用于哪类对象」，持久化绑定属 Phase 3。
4. 不改动 agent 执行引擎的工具层、loop、synthesizer 内部算法。

## 输入输出

- 输入：现有 `card_decks` 表数据；`skills/*/SKILL.md`（7 个）；Go 内置
  Strategy（5 个，内容与 5 个内置卡组逐字重复）；硬编码文档抽取 workflow（3 个）。
- 输出：统一的技能表 `skills`；`/skills` 顶层页面；统一的 `/agent/skills` API。

## 影响范围

- 数据库：`card_decks` 表重命名为 `skills`、`synthesis_prompt` 列重命名为
  `prompt`、`agent_sessions.card_deck_id` 外键列重命名为 `skill_id`；新增
  `target_type`、`config` 两列（AutoMigrate 增量列）。
- 后端：`pkg/agent`（engine / strategy / skill / skill_prompt）、
  `internal/models`、`internal/bootstrap`、`pkg/api/agent`、`pkg/api/doccollection`。
- 前端：顶层导航、新建 `/skills` 页、`/analysis-templates` 改为重定向、
  agent-workbench 子页、`lib/api.ts`、`lib/i18n.tsx`。
- 不影响：draw 模块、graph-db、diagram-sets、doc-collections 的文档数据本身。

## 约束条件

- 遵循 GORM AutoMigrate + `internal/bootstrap` 迁移助手的既有迁移范式。
- 表 / 列重命名须幂等、可重复执行（容器重启不报错）。
- 文档抽取 attachment 的存储键（`structure` / `format` / `reasoning`）保持不变，
  避免历史文档 attachments 数据失效。
- API 仅由本产品自有 Next.js SPA 消费（鉴权后），无外部第三方消费者；
  前端与后端在同一次任务内原子更新，可做干净切换。
- 凭证不落盘、不回显（沿用既有纪律）。

## 风险点

详见 `03-design.md` 风险评估。要点：表重命名失败、外键迁移失败、
SkillDefinition / 文档抽取→技能表字段映射语义错位、内置 Strategy 删除后
`Analyze` 端点失效、文档抽取执行路径改造回归、agent-workbench 子页回归。

## 验收标准

| ID | 验收项 |
| --- | --- |
| AC1 | 数据库中只剩一张技能表 `skills`，原 CardDeck / Strategy / SkillDefinition / legacy Skill / 文档抽取 workflow 五源定义全部归一 |
| AC2 | 文档抽取的 3 个 workflow 成为 `target_type=document` 的技能行；文档编辑页「运行 agent」仍可正常触发并写回 attachments |
| AC3 | 顶层导航「分析模板」→「SKILL集」，`/analysis-templates` 重定向到 `/skills` |
| AC4 | `/skills` 页以卡片网格展示全部技能，可按分类 / 来源 / target_type 筛选 |
| AC5 | 既有功能不回归：运行 strategy 技能出报告、运行 freeform 技能、`Analyze` 端点、agent-workbench 各页正常 |
| AC6 | `go build ./...` + 前端 `npm run build` 通过；冒烟验证技能列表与至少一次技能运行 |
| AC7 | P 级附加：回滚方案、灰度建议、监控观察点齐备 |
