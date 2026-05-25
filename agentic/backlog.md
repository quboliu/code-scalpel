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
