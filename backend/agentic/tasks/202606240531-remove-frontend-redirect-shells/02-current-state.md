# 02 现状分析

## 文档信息

- Task ID: 202606240531-remove-frontend-redirect-shells
- 需求标题: 删除前端 redirect 兼容壳
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前 route 文件

待处理的 route 文件共 12 个：

- `web/app/src/app/(dashboard)/analysis-templates/page.tsx`
- `web/app/src/app/(dashboard)/graph-templates/page.tsx`
- `web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx`
- `web/app/src/app/(dashboard)/graph-db/page.tsx`
- `web/app/src/app/(dashboard)/graph-db/[codesetId]/layout.tsx`
- `web/app/src/app/(dashboard)/graph-db/[codesetId]/page.tsx`
- `web/app/src/app/(dashboard)/graph-db/[codesetId]/analysis/page.tsx`
- `web/app/src/app/(dashboard)/graph-db/[codesetId]/catalog/page.tsx`
- `web/app/src/app/(dashboard)/graph-db/[codesetId]/explorer/page.tsx`
- `web/app/src/app/(dashboard)/graph-db/[codesetId]/insights/page.tsx`
- `web/app/src/app/(dashboard)/graph-db/[codesetId]/qa/page.tsx`
- `web/app/src/app/(dashboard)/graph-db/[codesetId]/query/page.tsx`

## 2. 代码引用

### 2.1 `analysis-templates`

现状是 server-side `redirect('/skills')`。除 route 文件和文档外，没有发现活导航入口。

### 2.2 `graph-templates`

现状是 server-side `redirect('/diagram-sets')` 或 `redirect('/diagram-sets?from=legacy&legacy_id=...)`。顶部导航已指向 `/diagram-sets`，只剩注释提到旧路由仍保留。

### 2.3 `graph-db`

多数页面 client-side redirect 到 `/codesets/[id]/*`。该目录内部 `layout.tsx` 仍有自引用 tab link 和 codeset selector，但如果删除整个 route，这些自引用会一起消失。

仍需同步的活代码：

- `web/app/src/components/layout/immersive-mode.tsx` 特判 `segments[0] === 'graph-db'`。
- `web/app/src/lib/cody/page-context.ts` 有 `/graph-db` 和 `/graph-templates` matcher。
- `web/app/src/components/layout/top-navbar.tsx` 注释仍称 `/graph-templates` route 保留。

## 3. 文档引用

必须更新：

- `docs/access-pages.md`：当前把旧 route 标为 redirect；删除代码后必须改为 deleted，否则 route drift 会失败。
- `docs/onboarding/前端篇.md`：当前把 `graph-db`、`graph-templates`、`analysis-templates` 列为模块。
- `docs/architecture/overview.md`：目录树仍列 `graph-templates` / `analysis-templates`。

可保留历史引用：

- `agentic/tasks/**` 中历史任务记录。
- `docs/lessons/**` 和 `docs/insights/**` 中作为历史案例的引用。
- `docs/onboarding/_codex-review.md` 作为历史 review 记录。

## 4. 约束

- `scripts/check-routes-drift.sh` 要求 `docs/access-pages.md` 的 alive / redirect route 与代码 route 一一对应；删除 route 后必须从 alive/redirect 表移除。
- 删除 route 后旧 URL 会 404，这是本切片接受的行为。
- 替代入口为 `/skills`、`/diagram-sets`、`/codesets` 与 `/codesets/[id]/*`。

## 5. 结论

`analysis-templates`、`graph-templates`、`graph-db` 可以作为 R1 一次性删除，但必须同步清理 Cody / immersive 识别逻辑和 access pages 文档。
