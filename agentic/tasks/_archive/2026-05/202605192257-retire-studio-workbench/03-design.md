# 03 方案设计 — 下线 Studio 工作台

## 文档信息

- Task ID: 202605192257-retire-studio-workbench
- 日期: 2026-05-19

## 候选方案对比

| 方案 | 描述 | 取舍 |
| --- | --- | --- |
| A 仅移除导航入口 | 删 3 个入口，保留 `studio/page.tsx` 不可达 | 留死代码，违反「不污染仓库」原则 |
| B 移除入口 + 删工作台页（**选定**） | 删 `studio/page.tsx` + 删 3 入口 + 修 backHref + 清死 i18n；保留 runs/artifacts/_components | 范围精准，无死代码，agent 流程不受影响 |
| C 全量路由重构 | 把 runs/artifacts 迁出 `/studio/` 路径 | 超出「下线入口」范围，链接面大、风险高，留作独立任务 |

## 最终方案（B）与理由

用户意图是「彻底下线工作台」。工作台能力已被 paper 卡完全替代，`studio/page.tsx`
删除后即为死代码，按 CLAUDE.md「无业务必要的旧逻辑不应保留污染仓库」应一并删除。
`studio/runs` 与 `studio/artifacts` 是 agent/paper 流程查看产物的必经页，保留；
其 URL 仍带 `/studio/` 段属可接受的历史路径，迁移留作独立任务（方案 C）。

## 变更点清单

### 删除

- `web/app/src/app/(dashboard)/codesets/[id]/studio/page.tsx`

### 移除入口

| 文件 | 改动 |
| --- | --- |
| `codesets/[id]/layout.tsx` | 删 tabs 数组中 studio 项；删未再使用的 `Sparkles` 导入 |
| `codesets/[id]/page.tsx` | 删 studio `<QuickLink>`；删未再使用的 `Sparkles` 导入 |
| `tasks/generation/page.tsx` | run 卡片 `<Link>` 由 `.../studio` 改为 `.../studio/runs/${run.id}` |

### 修正 backHref

| 文件 | 改动 |
| --- | --- |
| `studio/runs/[runId]/page.tsx` | 2 处 `/codesets/${id}/studio` → `/codesets/${id}/agent` |
| `studio/artifacts/[artifactId]/page.tsx` | 1 处 `/codesets/${id}/studio` → `/codesets/${id}/agent` |

### 清理死 i18n 键（两 locale en + zh）

- `layout.studio`
- `projectOverview.studio` / `projectOverview.studioDesc`
- `studio.*` 中 page.tsx 专属区段（`kicker` / `title` / `subtitle` / `projectMissing` /
  `configure*` / `composeHome*` / `preview*` / `templateSnapshot*` / `fields.*` /
  `modeDocument` / `modeDiagram` / `templateSelectPlaceholder` / `diagramSetSelectPlaceholder` /
  `referenceDocs*` / `tooManyRefDocs` / `goalPlaceholder` / `scopePlaceholder` /
  `noTemplates` / `noDiagramSets` / `executionPending*` / `generateDisabled` / `generateAction`）
- 保留 runs/artifacts/_components 仍使用的 `studio.*` 键（artifact*/run*/workflow*/feedback*/
  report*/lineage*/revision*/tab*/status* 等）

## 接口/数据结构/配置变更

无。纯前端路由与文案改动，不涉及后端 API、DB、配置。

## 兼容性影响

- `/codesets/<id>/studio` 路由变为 404（工作台页已删）。该路径无外部契约，仅内部导航。
- 已删除该路径的所有内部入口与 backHref，不留死链。

## 回滚方案

`git revert` 本任务 commit 即可。纯前端、无数据/schema 变更，回滚零成本。

## 验证方案

1. `docker compose build frontend` 构建通过（TS 严格模式会暴露死导入）
2. 重启 frontend 容器
3. 浏览器核验：codeset 顶部导航无 Studio tab；overview 无 Studio QuickLink；
   `/codesets/<id>/studio` 404；agent 流程产物详情页可达、返回按钮有效
