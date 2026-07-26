# Lane A / T1-C 剩余错误态迁移报告（P13 #2 + P20 #3)

- 分支：`feat/202607192147-kimi-uiux-lane-a-t1c-errors`
- 起始 HEAD：`0d073c64251c1acb39d73ca167536be11b210e9f`
- 日期：2026-07-20

## 实际改动

### 1. `src/modules/diagram-sets/pages/list-page.tsx`(P13 `/diagram-sets`)

- 新增导入 `ErrorState`（来自 `@/components/hf/ErrorState`)。
- `error ?` 分支：删除手写灰底错误卡（灰底容器 + 红字/详情 `<p>` + 原生 `<button>`)，替换为共享 `ErrorState`:
  - `variant="page"`
  - `title={t('diagrams.backendError')}`
  - `error={error}`
  - `onRetry={refetch}`(`useDiagramSets` 返回的真实 refetch)
  - `retryLabel={t('diagrams.retry')}`
- loading / empty / masonry / selection / reindex / 分页等其余逻辑未动。

### 2. `src/modules/paradigms/pages/detail-page.tsx`(P20 `/paradigms/[id]`)

- 新增导入 `ErrorState`（来自 `@/components/hf/ErrorState`)。
- `BacklinksPanel` 新增必选参数 `onRetry: () => void`；调用点传入 `() => { void linkedAssetsQuery.refetch() }`。
- `BacklinksPanel` 内单行红字 `backlinksError` 替换为共享 `ErrorState`:
  - `variant="inline"`
  - `title={t('paradigms.detail.backlinksError')}`
  - `onRetry={onRetry}`
  - `retryLabel={t('paradigms.actions.retry')}`
- backlinks 的 loading / empty / 分组 / 链接语义未动；冻结 / 编辑 / 版本 / 正文宽度 / owner 权限未动。

### 3. 本报告文件（新建）

## i18n

- 未新增任何 key。复用既有 key:`diagrams.backendError`、`diagrams.retry`、`paradigms.actions.retry`、`paradigms.detail.backlinksError`(en/zh 均已确认存在）。

## 验证结果

- `git diff --check`：通过（无输出）。
- `npm run typecheck`(`tsc --noEmit`)：通过，无错误。
- `npx eslint src/modules/diagram-sets/pages/list-page.tsx src/modules/paradigms/pages/detail-page.tsx`：通过，无 error / warning 输出。
- 未运行测试（本包禁止改测试，任务未要求执行）。

## `git status --short`（报告完成后的最终审计状态）

```
 M src/modules/diagram-sets/pages/list-page.tsx
 M src/modules/paradigms/pages/detail-page.tsx
?? agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t1c-error-migrations.md
?? node_modules
```

（以上为本报告写入完成后的真实工作区状态：两个生产文件为修改、本报告为新增；`node_modules` 为既有未跟踪 symlink，未触碰。)

## diff 边界确认

`git status --short` 与 `git diff --name-only` 核对：改动仅涉及以下三条白名单路径，无越界写入：

1. `src/modules/diagram-sets/pages/list-page.tsx`
2. `src/modules/paradigms/pages/detail-page.tsx`
3. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t1c-error-migrations.md`

## 既有 warning / 备注

- 无新增 warning。`node_modules` 未跟踪状态为工作区既有情况，与本次改动无关。

## Codex 独立审计

- Codex 逐行核对两份生产 diff，并回查 `useDiagramSets.refetch` 与 React Query `refetch` 的真实契约；生产实现无需纠正。
- 首次报告审计发现 status 代码块漏列生产修改与报告本身；已把缺陷精确退回同一 Kimi session 修正。纠偏首个 Edit 因原文半角右括号不匹配而 fail-closed，按实际文本重试后修复，生产文件全程未被触碰。
- Codex 另行新增 `src/__tests__/diagram-sets/list-page-error-state.test.tsx` 与 `src/__tests__/paradigms/detail-page-backlinks-error.test.tsx`，分别钉住共享 alert/真实列表重试，以及 backlinks 错误不伪装为空态/真实 query refetch。
- 独立验证：2 files/2 tests、`npm run typecheck`、四个生产/测试文件 ESLint 与 `git diff --check` 全部通过，无 warning。
