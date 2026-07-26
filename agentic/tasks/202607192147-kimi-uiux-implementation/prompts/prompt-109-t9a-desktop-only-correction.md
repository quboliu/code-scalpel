# T9-A / P16 审计返修：撤回新增移动端骨架行为

你是 Kimi Code K3。你刚完成 T9-A；Codex 的独立验收发现一个明确、不接受讨论的偏差。请你本人在当前 worktree 立即完成这一个返修，不要开始 T9-B。

## 已证实偏差

用户明确要求“不做移动端”。你的 `page.tsx` loading 骨架新增了以下窄视口专项布局：

- `sm:block` 的 header 控件骨架；
- `grid-cols-[minmax(0,1fr)]` 与 `lg:grid-cols-[260px_minmax(0,1fr)_360px]` 的骨架列切换；
- `hidden ... lg:block` 的两侧骨架。

这与本轮用户约束及你的报告中“未新增任何移动端断点”相矛盾。测试也将此新增响应式断言写成了预期。该项必须撤回；不可通过解释为“既有 fallback”来保留。

## 授权范围

可读：当前 T9-A 已修改文件、T9-A 报告、专属页面测试与实施规格。

可写仅限：

- `src/app/(dashboard)/doc-collections/[documentId]/page.tsx`；
- `src/__tests__/doc-collections/document-reader-page.test.tsx`；
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9a-document-reader-implementation.md`；
- 本 prompt 文件仅在需澄清事实时。

禁止：不改其它产品文件/共享件/i18n/API/路由/全局 CSS/配置/服务/Docker；不提交、推送、部署、启动服务或端口；不委派子 agent。

## 完成标准

1. loading 骨架保留 T9-A 的桌面三栏阅读结构、`max-w-[820px]`、`aria-busy` 和加载可达性，但删除本批新增的所有 `sm:` / `md:` / `lg:` / `max-*:` 窄屏断点及单栏/隐藏侧栏逻辑；
2. 专属测试改为验证桌面骨架契约，不再断言或覆盖移动/窄屏行为；
3. 报告更正“无新增移动端断点”的事实、测试说明和写入说明，明确本次审计返修；
4. 运行 `git diff --check` 与 T9-A 专属 Vitest，报告实际结果；
5. 停止。终端总结只写返修结果、文件、测试与阻塞（若有）。
