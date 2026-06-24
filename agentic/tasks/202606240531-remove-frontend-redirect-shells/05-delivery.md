# 05 交付总结

## 文档信息

- Task ID: 202606240531-remove-frontend-redirect-shells
- 需求标题: 删除前端 redirect 兼容壳
- 日期: 2026-06-24
- 负责人: Codex
- 闭环状态: 已闭环

## 1. 变更摘要

本任务完成 R1 代码重构切片：删除前端中已经没有真实产品能力的 redirect 兼容壳，让旧入口不再继续冒充现役模块。

已删除：

- `web/app/src/app/(dashboard)/analysis-templates/`
- `web/app/src/app/(dashboard)/graph-templates/`
- `web/app/src/app/(dashboard)/graph-db/`

已同步：

- `web/app/src/components/layout/immersive-mode.tsx` 移除 `graph-db` 全宽特判。
- `web/app/src/components/layout/top-navbar.tsx` 移除旧 `graph-templates` 保留说明。
- `web/app/src/lib/cody/page-context.ts` 移除旧 route matcher。
- `web/app/src/app/(dashboard)/diagram-sets/page.tsx` 移除旧 `from=legacy&legacy_id` banner。
- `docs/access-pages.md` 将旧 route 改入 deleted，并补齐 5 个既有 alive route 漏记项。
- `docs/onboarding/前端篇.md` 和 `docs/architecture/overview.md` 移除旧模块说明。

## 2. 验收结果

| 验收项 | 结果 |
| --- | --- |
| 旧 route 文件删除 | 通过 |
| 活前端源码无旧 route 引用 | 通过 |
| route drift 检查 | 通过，`50/50` 对齐 |
| lint / build | 通过，有既有 warning |
| 浏览器症状验证 | 通过，旧入口返回 404，`/login` 控制页 200 且 console error 为 0 |

## 3. 关键决策

- 旧 URL 不再 redirect，改为 404，这是 R1 的目标行为。
- 不新增 410 页面，避免继续保留兼容壳。
- 不处理既有 lint warning 和 Dependabot 告警，避免扩大本切片范围。
- `docs/access-pages.md` 漏记的既有 alive route 一并补齐，否则 route drift 无法作为可靠门禁使用。

## 4. 残余风险

- 使用旧书签访问 `/analysis-templates`、`/graph-templates`、`/graph-db` 的用户会看到 404。
- 历史任务文档和 lessons 中仍可能出现旧路径引用，这些是历史记录，不应清理。
- 既有 lint warning 仍存在，需要后续按模块重构处理。

## 5. 下一步建议

下一步进入 R2：处理 graph `_legacy` / `_v2` 双实现和 `GraphPageClient` 相关残留。建议先做只读现状图，把真实入口、feature flag、逃生路径和共用组件边界列清楚，再决定是删除 `_legacy` 还是先把共用部件抽到稳定层。

## 6. 闭环结论

R1 已完成并通过验证，可以提交。旧 redirect 壳已从前端 route、辅助识别逻辑和文档索引中移除。
