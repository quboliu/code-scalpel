# 05 交付总结与闭环

## 任务目标

把 `/workbench` 从 4 卡片平铺改成 VSCode 系 IDE 布局：左侧 MyBucket Explorer 常驻侧栏 + 右侧欢迎页（快捷启动 + 最近打开）。

## 变更说明

### 改/建文件

- 新增 `web/app/src/components/workbench/BucketExplorer.tsx`：左侧扁平文件树。数据 `api.studio.listAssets({type:'all',status:'all',q,page_size:100})`；每项类型图标（diagram=Network/sky，doc=FileText/violet）+ 名称 + engine/类型徽标 + 未发布小圆点；搜索框 250ms 防抖；加载/错误/空态；点节点按约定跳编辑器；依据 URL hash/search 高亮当前打开项。
- 改 `web/app/src/app/(dashboard)/workbench/layout.tsx`：IDE 外壳——左 `<aside>`（260px，可折叠到 0）+ 6px 折叠把手（`PanelLeftClose/Open`）+ 右 `<main overflow-y-auto>` 包 children。仅作用于 workbench 段。
- 改 `web/app/src/app/(dashboard)/workbench/page.tsx`：欢迎页——标题 + 三大启动 tile（New Draw/Doc/Code 跳 `/workbench/draw|doc|code`）+「最近打开」列表（同接口 page_size=8，按 updated_at 倒序，点击跳编辑器，附「在我的草稿盘查看全部」链到 `/studio`）。
- 改 `web/app/src/lib/i18n.tsx`：仅 `workbench.explorer.*` + `workbench.home.*` 中英成对新增，未动其它区域。

### 数据来源与字段

`StudioAsset`：`kind('diagram'|'doc')`、`id`、`title`、`engine?`、`status`、`has_unpublished_changes`、`updated_at`。左树与最近打开共用此模型与同一接口。

## 闭环验收

- 已完成：四处代码改动 + 4 个 i18n 段中英、5 份任务文档 + commands。
- 静态自检通过（类型/icon/token/路由约定/作用域，见 04）。
- 未完成（转组长）：tsc（本 worktree 无 node_modules）、动态浏览器验证、长页面侧栏不退化验证、commit/push 集成。

## 风险点

- 折叠侧栏用 `w-0 overflow-hidden`，主区 `flex-1 overflow-y-auto`；长内容子页（draw 画布等）的滚动/sticky 行为需组长在长页面实测，避免 fixed/sticky 退化。
- Explorer 一次拉 100 条无分页加载更多；草稿极多时可能截断，后续可加「查看全部」入口（已链到 /studio 兜底）。
