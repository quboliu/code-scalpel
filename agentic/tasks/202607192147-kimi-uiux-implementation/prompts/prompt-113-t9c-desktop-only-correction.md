# T9-C 审计返修：撤回新增移动端断点

你是 Kimi Code K3。Codex 审计确认 T9-C 新增了移动端断点，违反用户“不做移动端专项”约束。请只完成这一项返修，随后停止。

已证实的本批新增断点包括 `tasks/page.tsx` 的 `sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5`，以及 `tasks/agent/page.tsx` 的 `sm:inline`、`md:grid-cols-3`、`2xl:grid-cols-6`。不得用“响应式已有”解释保留。

只可写 `src/app/(dashboard)/tasks/page.tsx`、`src/app/(dashboard)/tasks/agent/page.tsx`、T9-C 直接测试、`reports/t9c-tasks-agent-implementation.md` 和本 prompt。删除本批新增的 `sm:`/`md:`/`lg:`/`xl:`/`2xl:`/`max-*:` 断点与依赖它们的测试预期，保留桌面设计、所有真实状态和可访问性。不得改其他文件、不得 commit/push/deploy/服务/子 agent。

运行 diff-check 与 T9-C 相关测试，报告实际结果；报告必须更正“未新增移动端”事实并写明返修。不要开始 T9-D。
