# 交付总结

## 变更说明

本任务完成 R3：清理旧 Draw V2 / Studio smoke 执行入口。

已删除：

- `scripts/draw-v2-smoke.mjs`
- `scripts/draw-v2-phase2-smoke.mjs`
- `scripts/draw-v2-phase3-smoke.mjs`
- `scripts/draw-v2-phase4-smoke.mjs`
- `scripts/draw-v2-phase5-smoke.mjs`
- `scripts/draw-v2-probe.mjs`
- `scripts/studio-browser-smoke.mjs`

已移除：

- `web/app/package.json` 的 `smoke:studio` npm script。

已更新：

- `scripts/README.md`：明确旧 Draw V2 / Studio smoke 已删除，现役脚本应使用 `draw-v3-*`、`workbench-doc-*.mjs`、`verify-ua-cards-parity.cjs` 等。
- `docs/architecture/refactor-scope-2026-06-24.md`：把 R3 状态标为已执行。
- `docs/architecture/overview.md`、`docs/onboarding/前端篇.md`、`docs/onboarding/后端篇.md`：修正当前架构说明与 Bucket / studio 历史命名关系。
- `web/app/src/lib/i18n.tsx`：把 Bucket 页错误/加载文案从 Studio 改为 Bucket。
- `web/app/src/__tests__/tasks/services-i18n.test.tsx`：修正既有脆弱断言，允许同一状态文案在页面中出现多次。

## 验证结果

通过：

- 旧脚本不存在检查。
- 旧入口残留搜索。
- 保留 smoke 脚本 `node --check`。
- `bash scripts/check-routes-drift.sh`，`mismatch=0`。
- `npm run lint`，退出码 0，仍有既有 warning。
- `npm run build`，退出码 0。
- `npm run test -- src/__tests__/tasks/services-i18n.test.tsx`，2/2 通过。
- `npm test`，87 个测试文件、439 个断言通过。
- `git diff --check`。

## 未做事项

- 未迁移 `/studio` 路由、`pkg/api/studio`、`api.studio`、`StudioAsset`、`studio_labels` 等历史代码标识符。
- 未新写 Bucket smoke。真正的 Bucket smoke 应随 R7 Bucket 命名迁移一起设计，避免当前半迁移。
- 未处理 Dependabot 漏洞告警。

## 闭环结论

R3 已闭环。脚本目录不再暴露旧 Draw V2 / Studio 可执行验证入口，当前文档明确了这些入口已删除，并保留了后续 R7 Bucket 命名迁移的边界。

下一步建议进入 R4：拆 `pkg/api/router.go` composition root。这个切片会开始触及后端代码组织，但仍属于目录/布局层面的 seam 加深，不需要先处理依赖漏洞。
