# 05 交付总结：Composer Candidate Registry 深化

本任务已闭环。

## 变更内容

- 新增 `web/app/src/components/composer/candidateCatalog.ts`，集中 Composer `@` 候选的 fetch、payload normalise、默认 page size、Cody builtin 图集合并去重、默认引用 label lookup。
- `web/app/src/components/cody/codyRegistry.tsx` 改为只声明 Cody 稳定全集 registry 的 kind / icon / label / command，候选逻辑复用 Candidate Catalog。
- `web/app/src/components/cody/Cody.tsx` 的默认引用 label 回填改为从共享 Candidate Catalog 导入。
- `web/app/src/components/doc-workbench/docRegistry.tsx`、`web/app/src/app/(dashboard)/workbench/draw/components/chat/drawRegistry.tsx`、`web/app/src/app/(dashboard)/codesets/[id]/agent/codeRegistry.tsx` 均移除本地重复 fetch+map。
- `web/app/src/components/composer/index.ts` 导出共享候选函数。
- 新增 `web/app/src/__tests__/components/composer-candidate-catalog.test.ts`，覆盖共享候选 Module 的主要行为。

## 架构结论

本轮没有改变 `ComposerRegistry` 公共接口，而是在接口背后加深 Implementation。surface registry 现在主要表达“这个表面允许哪些 kind 与命令”，资产候选如何调用 endpoint、如何映射成 `CandidateItem`、Cody 如何拉 builtin 图集和查 label，集中在一个 Module。这样符合 ADR 0015 的“单一 Composer + 注入式注册表”，也保留 ADR 0015 / 0013 的 owner-scoped + Fork-first 语义。

## 验证结论

- `cd web/app && npx vitest run src/__tests__/components/composer-candidate-catalog.test.ts src/__tests__/components/composer-candidates.test.ts src/__tests__/components/composer-browse-modal.test.tsx`：通过，3 个测试文件、8 个测试用例。
- `cd web/app && npx tsc --noEmit`：通过。
- `git diff --check`：通过。

## 后续建议

下一片可以继续处理 Composer 前端的剩余浅层：`BrowseModal` / `MentionPopover` 对 kind preview 文案和 fallback icon 仍有部分 kind 级规则，后续可评估是否收敛成“Reference Presentation Catalog”。优先级低于后端 Agent Harness / Conversation Store 这类更大架构线。
