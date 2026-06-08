# 05 交付总结与闭环

本次任务目标是进入 `improve-codebase-architecture` 候选 1「Composer Context Resolution Module」的 grilling loop。当前阶段先只读代码并整理第一轮需要用户确认的设计分歧；用户确认后，已按 skill 纪律把新领域词补入 `CONTEXT.md`。未修改业务代码，未提出具体 Go Interface 草案。

## 当前发现

1. `drawchat` 与 `pkg/agent` 都在做 `@` 引用水合：codeset 走句柄，diagram/document/paradigm 走 inline，且都有单条与总额字符预算。
2. `doccreation` 的语义不同：它不是 inline 水合，而是把 `@codeset` / `@diagram_set` / `@writing_paradigm` 折叠进已有 `Plan` 字段，然后复用 Plan 校验链。
3. `@writing_paradigm` 的 id 语义已经漂移：Doc Workbench 与 Cody 候选使用 `document_template_versions.id`，`pkg/agent` resolver 优先支持 version id 并兼容 template id，但 `drawchat` resolver 仍按 `document_templates.id` 查默认版本。
4. 可见性规则也有差异：ADR 0015 强调 `@` owner-scoped + Fork-first，但现状 Cody 会列平台 builtin 图集，写作范式 / 图范式候选与 resolver 也允许 system 可见性；这应被明确为平台内置资源例外，不能混同他人 public 资产。
5. 因为 surface 注入模式不同，深 Module 不应只是把现有 resolver 抽成公共函数。更合理的方向是集中解释 `@`/`/` 的身份、可见性、版本、预算和解析结果，再由各 surface Adapter 映射到 draw prompt、agent query 或 doc Plan。

## 已确认问题

第一轮已确认三条约束：

1. `@writing_paradigm` 等版本化范式的引用 id 是否统一为版本 id，旧 template id 只作为兼容输入处理。
2. `@` 的 Fork-first 是否允许平台 system/builtin 资源作为例外；第三方 public 资产仍必须先 Fork。
3. 新 Module 是否拥有解析、可见性、预算和解析结果语义，而 surface Adapter 只负责最终注入形态。

## 文档更新

已在 `CONTEXT.md` 的「对话 Composer（@ 引用 / 命令）」簇新增 **Composer 上下文解析（Composer Context Resolution）** 词条，明确它负责 `kind/id` 解释、owner-scoped + Fork-first 校验、平台 system/builtin 资源例外、版本化范式引用、inline/handle 策略、预算截断与命令 skill prompt 读取；各 surface 只负责把解析结果适配为 draw prompt、agent query 或 Doc Workbench Plan 字段。

## 已确认的 Seam

用户已确认 Composer Context Resolution 的 Seam 放在后端共享 Module。前端 Composer 继续只负责候选、chip 和结构化负载；`drawchat`、Cody / code-agent、Doc Workbench 都作为 Adapter，不再各自解释 `kind/id`、可见性、预算或命令 Skill prompt。

## 已确认的解析结果形态

用户已确认 Composer Context Resolution 必须产出结构化解析结果，不直接产出单一 prompt 文本。结构化结果至少要能表达 inline blocks、handle references、Plan field effects、command prompt、dropped references、budget metadata；各 Adapter 再渲染成 draw prompt、agent query 或 Doc Workbench Plan 字段。

## 已确认的依赖与测试策略

用户已确认数据库查询归共享 Module，候选列表不并入，旧 resolver 测试迁移到新 Module Interface 测试后删除。数据库查询按 local-substitutable 依赖处理，用 SQLite/GORM 测试覆盖；候选菜单继续由前端 registry 与现有列表端点负责。

任务当前未完成，下一步继续确认实现切片顺序。
