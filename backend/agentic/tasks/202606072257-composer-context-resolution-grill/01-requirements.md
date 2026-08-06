# 01 需求分析

## 背景

用户已确认 `Composer Context Resolution Module` 的底层约束：版本化范式引用统一使用版本 id；Fork-first 允许平台 `system/builtin` 资源例外；新 Module 拥有解析、可见性、预算与解析结果语义，各 surface 只做 Adapter。此前已把 `Composer 上下文解析（Composer Context Resolution）` 补入 `CONTEXT.md`，现在从 grilling 转入第一个可执行重构切片。

## 目标

1. 新增后端共享 Composer Context Resolution Module，集中解释 Composer 发来的结构化 `{kind,id,label}` 引用和 `/` command。
2. Module 的 Interface 产出结构化解析结果，能表达 inline blocks、handle references、Plan field effects、command prompt、dropped references、budget metadata。
3. 第一切片只建立 Module 与 Module Interface 测试，暂不迁移 `drawchat`、Cody / code-agent、Doc Workbench 调用链。
4. 用 SQLite/GORM 测试覆盖 owner-scoped + Fork-first、平台 `system/builtin` 例外、版本 id、template id 兼容、预算截断与 command skill prompt。

## 用户故事

- 作为后续重构者，我希望 `@` 引用和 `/` command 的核心解释只在一个 Module 中维护，这样 surface Adapter 不再重复实现可见性、版本选择和预算规则。
- 作为 Cody / Draw / Doc Workbench 的调用方，我希望共享 Module 返回结构化结果，这样每个 surface 可以用自己的 Adapter 映射到 agent query、draw prompt 或 Plan 字段。
- 作为测试维护者，我希望以 Module Interface 测试替代多处浅 resolver 测试，这样行为差异能在迁移前被锁住。

## 非目标

- 本切片不迁移任何现有 surface 调用，不删除旧 resolver。
- 不修改前端 Composer registry、候选 fetcher 或候选端点。
- 不新增数据库结构，不修改生产配置或部署脚本。
- 不改变 ADR 0015 的前端候选职责：前端仍只负责候选、chip 和结构化负载。

## 输入输出

- 输入：`userID`、结构化 `Reference{kind,id,label}` 列表、可选 `CommandInvocation{skill_slug,builtin}`。
- 输出：结构化 `Result`，包含可 inline 的上下文块、只作为句柄传递的大资源、Doc Workbench Plan 字段效果、命令 prompt、被丢弃引用与预算使用信息。

## 验收

1. 新增共享 Module 与公开类型，旧调用链保持不变。
2. Module Interface 测试覆盖 codeset handle、diagram/document/paradigm/file inline、Plan field effects、command skill prompt、不可见引用丢弃、平台 `system/builtin` 例外、写作范式 version id 与 template id 兼容、预算 metadata。
3. `go test` 覆盖新增 Module，且旧 `pkg/agent` resolver 测试继续通过。
4. 任务文档补齐 `01` 至 `05` 与 `commands.md`，明确本切片未迁 surface 调用。
