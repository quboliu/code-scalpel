# 05 交付总结与闭环

本次任务从 `improve-codebase-architecture` 候选 1「Composer Context Resolution Module」的 grilling loop 启动：先只读代码并整理设计分歧，随后按用户确认补充 `CONTEXT.md` 领域词，最后进入第一切片实施，新增后端共享 Module 与 Module Interface 测试。

## 当前发现

1. `drawchat` 与 `pkg/agent` 都在做 `@` 引用水合：codeset 走句柄，diagram/document/paradigm 走 inline，且都有单条与总额字符预算。
2. `doccreation` 的语义不同：它不是 inline 水合，而是把 `@codeset` / `@diagram_set` / `@writing_paradigm` 折叠进已有 `Plan` 字段，然后复用 Plan 校验链。
3. `@writing_paradigm` 的 id 语义已经漂移：Doc Workbench 与 Cody 候选使用 `document_template_versions.id`，`pkg/agent` resolver 优先支持 version id 并兼容 template id，但 `drawchat` resolver 仍按 `document_templates.id` 查默认版本。
4. 可见性规则也有差异：ADR 0015 强调 `@` owner-scoped + Fork-first，但现状 Cody 会列平台 builtin 图集，写作范式 / 图范式候选与 resolver 也允许 system 可见性；这应被明确为平台内置资源例外，不能混同他人 public 资产。
5. 因为 surface 注入模式不同，深 Module 不应只是把现有 resolver 抽成公共函数。更合理的方向是集中解释 `@`/`/` 的身份、可见性、版本、预算和解析结果，再由各 surface Adapter 映射到 draw prompt、agent query 或 doc Plan。

## 已确认约束

已确认的关键约束：

1. `@writing_paradigm` 等版本化范式的引用 id 统一为版本 id，旧 template id 只作为兼容输入处理。
2. `@` 的 Fork-first 允许平台 system/builtin 资源作为例外；第三方 public 资产仍必须先 Fork。
3. 新 Module 拥有解析、可见性、预算和解析结果语义，surface Adapter 只负责最终注入形态。

## 文档更新

已在 `CONTEXT.md` 的「对话 Composer（@ 引用 / 命令）」簇新增 **Composer 上下文解析（Composer Context Resolution）** 词条，明确它负责 `kind/id` 解释、owner-scoped + Fork-first 校验、平台 system/builtin 资源例外、版本化范式引用、inline/handle 策略、预算截断与命令 skill prompt 读取；各 surface 只负责把解析结果适配为 draw prompt、agent query 或 Doc Workbench Plan 字段。

## 已确认的 Seam

用户已确认 Composer Context Resolution 的 Seam 放在后端共享 Module。前端 Composer 继续只负责候选、chip 和结构化负载；`drawchat`、Cody / code-agent、Doc Workbench 都作为 Adapter，不再各自解释 `kind/id`、可见性、预算或命令 Skill prompt。

## 已确认的解析结果形态

用户已确认 Composer Context Resolution 必须产出结构化解析结果，不直接产出单一 prompt 文本。结构化结果至少要能表达 inline blocks、handle references、Plan field effects、command prompt、dropped references、budget metadata；各 Adapter 再渲染成 draw prompt、agent query 或 Doc Workbench Plan 字段。

## 已确认的依赖与测试策略

用户已确认数据库查询归共享 Module，候选列表不并入，旧 resolver 测试迁移到新 Module Interface 测试后删除。数据库查询按 local-substitutable 依赖处理，用 SQLite/GORM 测试覆盖；候选菜单继续由前端 registry 与现有列表端点负责。

## 已确认的实现切片顺序

用户已确认按 1→2→3→4 迁移：先建立共享 Module 与 Module Interface 测试，不迁 surface；再迁 Cody / code-agent；然后迁 Draw，并把 inspector event 留在 Draw Adapter；最后迁 Doc Workbench，并保留既有 Plan 校验链。

## 本次实施内容

已完成第一切片：

1. 补齐 A 级任务文档，新增 `02-current-state.md` 与 `04-verification.md`。
2. 新增 `pkg/composerctx` 共享 Module，提供结构化 `Result` Interface。
3. Module 直接依赖 `gorm.DB` 与 `internal/models`，集中处理 owner/Fork-first、system/builtin 例外、版本化范式、inline/handle、Plan field effects、command prompt 与预算 metadata。
4. 新增 SQLite/GORM Module Interface 测试，覆盖核心解析语义。

本切片没有迁移任何 surface 调用，也没有删除旧 resolver；运行时行为保持现状。

## 验证结果

- `go test ./pkg/composerctx`：通过。
- `go test ./pkg/agent`：通过。
- `git diff --check`：通过。

## 闭环结论

第一切片已闭环。共享 Composer Context Resolution Module 的 Seam 已落到后端 `pkg/composerctx`，且 Interface 测试已锁住后续 Adapter 迁移需要复用的语义。下一步可以按已确认顺序迁移 Cody / code-agent Adapter。
