# 02 现状分析

## 当前实现位置

- `web/app/src/app/(dashboard)/workbench/page.tsx`：4 张卡片 grid（Draw / Doc / Code + Bucket 草稿盘指向 `/studio`），每张是 `Link` 跳子页。
- `web/app/src/app/(dashboard)/workbench/layout.tsx`：极薄 layout，仅 `flex h-full min-h-0 flex-1 flex-col` 包 children。
- 子页：`workbench/draw`、`workbench/doc`、`workbench/code`。

## 数据来源（关键发现）

- 草稿盘统一数据接口已存在：`api.studio.listAssets`（`GET /studio/assets`），返回 `StudioListAssetsResponse { items: StudioAsset[]; total; page; page_size }`。
- `StudioAsset` 字段：`kind: 'diagram' | 'doc'`、`id`、`title`、`engine?`、`status: 'draft' | 'published'`、`has_unpublished_changes`、`label_ids`、`updated_at`、`created_at`。
- 该接口同时覆盖未发布草稿与已发布资产（diagram + doc 统一模型），正是「我的草稿盘扁平文件列表」的最佳来源，比拼 `diagramSets.list({scope:'mine'})` + `documents.*` 更省事且字段已对齐。

## 打开编辑器的路由约定（来自 studio/page.tsx 的 openAsset）

- diagram → `router.push('/workbench/draw#load-diagram=<id>')`
- doc → `router.push('/workbench/doc?doc=<id>')`

本任务沿用同一约定，保证一致。

## i18n 结构

- `web/app/src/lib/i18n.tsx`：`messages: Record<Locale, Messages>`，`en` 从第 12 行起，`zh` 从第 1167 行起，扁平 key（点号命名）。
- 已有 `workbench.*` 区块（subtitle / cards.* / doc.* / publish.* 等）。`t(key, vars?)` 支持插值。

## 影响上下游

- layout 是 `(dashboard)` 下 `workbench` 段专属，天然只作用于 `/workbench` 及其子页 → 满足「侧栏仅 Workbench 内常驻」要求，无需额外路由判断。
- 主题 token `accent` / `accent-foreground` 在 `globals.css` + `tailwind.config.js` 均已定义，可用于树节点高亮。
