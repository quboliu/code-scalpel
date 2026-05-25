1. 当前的上传太慢了，才几兆就要好几秒。
2. 没有代码阅览页面。

## v1.2 文档与护栏增强

3. 把 `scripts/check-routes-drift.sh` 接入 CI（PR 触发）。
4. 增强 check-routes-drift：扫 `page.tsx` 内 `redirect(` / `router.replace(`
   自动判断 alive vs redirect 状态，与文档状态列比对。
5. API 路由清单自动化：从 `pkg/api/router.go` 反推，避免 README 手抄漂移。
6. 考虑 Next.js parallel route `@slot` 或 intercepted route 时，更新脚本规范
   化逻辑。
7. README 与 access-pages 信息重叠（codeset 子页面列表）：考虑 README 完全
   移除明细，全部交由 access-pages。

## sync-agentic Phase 3+（task 202605250459 推延项）

8. **Plugin 同步**：各工具 plugin schema 完全异构（Claude 的 hooks.json + skills 结构、
   OpenCode 的 `.opencode/plugins/` 自定结构、Antigravity 的 "skill/hook/subagent
   all-in-plugin" 打包）。机械同步不可行，需要 LLM 重度介入做语义转写或 wrapper 生成。
   等真出现"跨工具共享 plugin"需求再立项。
9. **sync-agentic pre-commit hook**：自动在每次 commit 前跑 `sync.py --dry-run` 
   预警；冲突时 commit 拒绝。当前手动触发起步，未来防漂移。
10. ~~**sync-agentic 写操作 no-op 检测**~~：✅ 已完成（task `202605250520-sync-agentic-noop-detection`）。重构 Codex config 写入为 main 统一 commit + 全局 write_if_changed helper，第 2 次后零写入。
11. **Antigravity plugin 体系跟进**：Antigravity 把 hook / subagent 都打包为
    plugin；等 Antigravity plugin schema 文档稳定后补 Antigravity 端的 hook 投射。
