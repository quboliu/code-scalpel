# 01 需求分析：Composer Candidate Registry 深化

## 背景

本任务延续 `$improve-codebase-architecture` 的 2.0 架构深化线。后端已把 Composer Context Resolution 与 Result Projection 收敛到 `pkg/composerctx`，前端共享 `Composer` 也已具备 registry-driven 机制；但 Cody / Doc / Draw / Code Agent 四个表面的 `@` 候选注册仍重复实现资产候选 fetch、候选字段归一、平台 builtin 图集合并、默认引用 label 查询等规则。

按照 ADR 0015，「Composer」应由单一组件承载通用机制，各表面只注入自己的能力注册表；按照 ADR 0013 与 ADR 0015，`@` 候选必须保持 owner-scoped + Fork-first，平台 system/builtin 资源是例外。本任务只收敛前端候选目录的 Implementation，不改变这些产品语义。

## 目标

- 新增一个更深的前端 Composer Candidate Registry Module，集中 `@` 候选的通用 fetch 与 normalise 规则。
- 让 Cody / Doc / Draw / Code Agent 的 surface registry 只保留表面差异：允许哪些 `ReferenceKind`、图标、标签、命令、engine / project 上下文。
- 保持现有 API、DTO、后端 resolver、UI 呈现与候选范围不变。
- 为共享候选 Module 增加聚焦单测，避免后续 surface registry 继续复制资产映射规则。

## 非目标

- 不改后端 Composer resolver、候选 endpoint 或权限策略。
- 不引入 Market public 资产直接 `@` 的能力。
- 不改 `Composer` 交互、chip / tray UI、BrowseModal 布局。
- 不处理统一资产模型的 P 级数据结构收敛。
- 不把 symbol / file 的后端解析补齐；本轮仅保持前端已有候选行为。

## 用户故事

- 作为维护者，我希望新增一个 `@` 资产 kind 时只在一个候选目录 Module 里补映射，而不是在 Cody / Draw / Doc / Code Agent 四处复制。
- 作为维护者，我希望 Cody 的默认引用 label 查询复用同一套候选规则，避免与候选菜单 drift。
- 作为使用者，我希望 `@` 菜单在各表面继续显示同样的资产、同样的 label / preview，不因为重构改变可引用范围。

## 输入输出

- 输入：现有四个 surface registry、`api.composer.*` 与 `api.space.listMyFiles` 候选端点、ADR 0015 / 0013。
- 输出：共享候选 Module、瘦身后的 surface registry、对应单测、验证记录与交付说明。

## 影响范围

- `web/app/src/components/composer/*`
- `web/app/src/components/cody/codyRegistry.tsx`
- `web/app/src/components/doc-workbench/docRegistry.tsx`
- `web/app/src/app/(dashboard)/workbench/draw/components/chat/drawRegistry.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/agent/codeRegistry.tsx`
- `web/app/src/__tests__/components/*`

## 约束

- 必须保留 ADR 0015 的 owner-scoped + Fork-first 语义。
- Cody 可额外引用平台 builtin 图集；不得把他人 public 图集混入 `@` 候选。
- 写作范式候选 id 继续使用 template version id。
- Draw 的 `diagram_set` / `diagram_paradigm` 继续支持 engine 过滤。
- Code Agent 的 symbol / file 继续只在 `projectId` 存在时启用。

## 风险

- 候选字段映射若变更，可能影响 MentionPopover / BrowseModal 预览。
- Cody 默认引用 label 查询若漏 kind，chip 可能回退为裸 id。
- 共享 Module 若承担过多表面差异，会把 surface registry 变成反向耦合。

## 验收标准

- 四个 surface registry 的可用 `ReferenceKind` 与命令配置保持不变。
- 候选 normalise 行为有单测覆盖，包含 codeset、diagram_set、自有+builtin 去重、document、writing_paradigm、diagram_paradigm、Cody my-files、code symbol/file。
- 前端聚焦测试通过。
- `git diff --check` 通过。
