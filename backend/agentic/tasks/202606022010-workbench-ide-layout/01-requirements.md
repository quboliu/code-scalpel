# 01 需求分析 —— Workbench 改 VSCode 系 IDE 布局

## 背景

`/workbench` 落地页当前是 4 张卡片平铺（Draw / Doc / Code / 草稿盘），缺乏「工作区外壳」的感觉。用户要对标 Antigravity IDE / VSCode，把 Workbench 重做成 IDE 系布局：左侧常驻资源管理器，右侧欢迎页 + 快捷启动。

## 目标

- 左侧 = MyBucket 直接展开成一个类 Explorer 的扁平文件树视图（常驻侧栏，列我草稿盘的资产）。
- 右侧主区 = 欢迎页 + 快捷启动：三个大按钮 New Draw / New Doc / New Code + 「最近打开」列表；点节点在主区打开对应编辑器。
- 侧栏仅在 `/workbench` 及其 Draw/Doc/Code 子页常驻（IDE 外壳），不影响 `/market` `/codesets` 等其它顶导航页。

## 非目标

- 不做文件夹/层级树（用户决策：扁平文件树）。
- 不动 Market、Studio、codesets 等页面源码（i18n.tsx 仅限 `workbench.*` 区）。
- 不引入新后端接口（复用既有 `/studio/assets`）。

## 用户故事

- 作为创作者，我打开 `/workbench` 就能在左侧看到自己所有草稿（图/文档），点一下直接进编辑器，不用先回卡片页再跳转。
- 作为创作者，我在欢迎页一眼看到三个「新建」大入口和最近打开列表，快速接续工作。

## 输入输出

- 输入：当前登录用户的草稿盘资产（`GET /studio/assets`）。
- 输出：左侧扁平列表 + 右侧欢迎页 + 最近打开列表。

## 影响范围

- `web/app/src/app/(dashboard)/workbench/layout.tsx`（加 IDE 外壳）
- `web/app/src/app/(dashboard)/workbench/page.tsx`（改欢迎页）
- 新增 `web/app/src/components/workbench/BucketExplorer.tsx`
- `web/app/src/lib/i18n.tsx`（仅 `workbench.*` 新增 key，中英）

## 约束

- 不运行 docker / 不起服务 / 不 commit / 不 push（组长负责集成与验证）。
- i18n 仅在 `workbench.*` 区域增删，减少与并行 market 分支的合并冲突。

## 风险

- 侧栏常驻定位（sticky/flex）在长内容子页可能退化，需组长在长页面验证。
- 本 worktree 无 node_modules，无法跑 tsc，只能静态自检。

## 验收

- `/workbench` 呈现左 Explorer + 右欢迎页；点左侧节点跳对应编辑器。
- 侧栏可折叠；空态/加载/错误态友好。
- 其它顶导航页不受影响。
