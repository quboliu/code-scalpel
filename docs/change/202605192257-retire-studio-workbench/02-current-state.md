# 02 现状分析 — 下线 Studio 工作台

## 文档信息

- Task ID: 202605192257-retire-studio-workbench
- 日期: 2026-05-19

## Studio 路由结构

```text
codesets/[id]/studio/
├── page.tsx                      # 工作台落地页（挑模板 + 填 goal + 提交生成）—— 待下线
├── _components.tsx               # 共享组件/工具（23 个 export）—— 保留
├── runs/[runId]/page.tsx         # 生成 run 详情页 —— 保留
└── artifacts/[artifactId]/page.tsx  # 产物详情页 —— 保留
```

## 依赖图（关键发现）

### `studio/_components.tsx` 被三方共用

| 消费方 | 用到的 export |
| --- | --- |
| `studio/page.tsx` | `ArtifactListCard` / `RunListCard` |
| `studio/runs/[runId]/page.tsx` | `ArtifactListCard` / `RunSummaryBanner` / `StudioTopNav` / `WorkflowStepTimeline` / `canCancelRun` / `canRetryRun` / `parseWorkflowSteps` / `summarizeWorkflowSteps` |
| `studio/artifacts/[artifactId]/page.tsx` | `EvidenceCoveragePanel` / `FeedbackList` / `StudioTopNav` / `WorkflowStepTimeline` / `getTranslatedRunStatus` / `summarizeWorkflowSteps` / `triggerBrowserDownload` |

结论：`_components.tsx` 不能删，runs/artifacts 页依赖它。删 page.tsx 后 `RunListCard`
等少数 export 变成未被引用，但未引用 export 不影响 Next 构建，本任务不深挖清理。

### agent / paper 流程依赖 studio 子路由

```text
agent/run/[slug]/page.tsx:562  →  router.push(`/codesets/${id}/studio/artifacts/${artifactId}`)
agent/page.tsx:744             →  router.push(`/codesets/${id}/studio/artifacts/${artifactId}`)
studio/artifacts/.../page.tsx:220  →  Link `/codesets/${id}/studio/runs/${runId}`
```

结论：**paper 卡产出的产物靠 `studio/artifacts` 页查看**，`studio/artifacts` 又链到
`studio/runs`。这两个详情页是 agent 流程的必经页，必须保留。整个 `/studio` 目录不能删。

## 指向 Studio 工作台的入口（待移除）

| # | 文件:行 | 现状 | 处理 |
| --- | --- | --- | --- |
| 1 | `codesets/[id]/layout.tsx:45` | 顶部导航 tab `{ href: .../studio, label: t('layout.studio'), icon: Sparkles }` | 删 tab + 删 `Sparkles` 导入 |
| 2 | `codesets/[id]/page.tsx:334-338` | overview 页 `<QuickLink href=.../studio icon=Sparkles>` | 删 QuickLink + 删 `Sparkles` 导入 |
| 3 | `tasks/generation/page.tsx:98` | 每条 run 卡片 `<Link href=.../studio>` | 改指 run 详情 `.../studio/runs/${run.id}`（语义更准） |

## backHref 死链（删 page.tsx 后会 404）

| 文件:行 | 现状 backHref/Link |
| --- | --- |
| `studio/runs/[runId]/page.tsx:84` | `backHref={/codesets/${id}/studio}` |
| `studio/runs/[runId]/page.tsx:182` | `<Link href={/codesets/${id}/studio}>` |
| `studio/artifacts/[artifactId]/page.tsx:173` | `backHref={/codesets/${id}/studio}` |

处理：统一改指 `/codesets/${id}/agent`（agent hub，产物的实际来源入口）。

## i18n 现状

- `layout.studio`（i18n.tsx）：仅 `layout.tsx:45` 使用 → 删 tab 后死键
- `projectOverview.studio` / `projectOverview.studioDesc`：仅 overview QuickLink 使用 → 死键
- `studio.*` 键（i18n.tsx 约 468-504 行区段）：经 grep 核对，runs/artifacts/_components
  使用的是另一批键（artifactContentTitle / runDetailTitle / feedback* 等）；
  该区段的 `studio.kicker` / `studio.fields.*` / `studio.diagramSet*` / `studio.referenceDocs*`
  等仅 `page.tsx` 使用 → 删 page.tsx 后全部死键

## 已知问题

- `tasks/generation/page.tsx` 的 run 卡片本就错误地链到通用工作台而非具体 run 详情，
  本任务顺带修正为链到 run 详情页
