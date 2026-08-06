# 03 方案设计

## 候选方案对比

- 方案 A（采用）：layout 直接接 IDE 外壳（左 Explorer + 把手 + 右 main）。因 `workbench/layout.tsx` 本就只作用于 workbench 段，无需路由判断，最简且零外溢。
- 方案 B（弃）：在更上层 `(dashboard)/layout.tsx` 加侧栏并按 pathname 判断是否 `/workbench`。会污染全局 layout，与并行分支冲突风险高，弃。

## 数据来源决策

统一用 `api.studio.listAssets({type:'all', status:'all', q, page, page_size})`，不拼多个接口。Explorer 取 page_size=100；欢迎页「最近打开」取 page_size=8（接口默认按 updated_at 倒序，取前 8）。

## 实施切片

1. i18n：`workbench.explorer.*` + `workbench.home.*`（中英）。
2. `BucketExplorer.tsx`：标题栏（刷新）+ 搜索框（250ms 防抖）+ 扁平列表（类型图标 + 名称 + engine/类型徽标 + 未发布小圆点）+ 加载/错误/空态。点击按约定跳编辑器；当前打开项依据 URL hash/search 高亮。
3. `layout.tsx`：两栏 flex 外壳，左 aside（260px，可折叠到 0）+ 6px 折叠把手 + 右 main（`overflow-y-auto`）。
4. `page.tsx`：欢迎页（标题 + 三大启动 tile + 最近打开列表）。

## 变更点

- 改 2 文件（layout、page），新增 1 组件，i18n 仅增 `workbench.*`。

## 接口/数据结构变更

无。纯前端复用既有接口与类型。

## 兼容性

- 路由约定与 studio 一致；不改后端，不改其它页面。

## 回滚

`git checkout` 这 4 个文件即可全量回滚，无数据迁移。

## 验证方案

- 静态：tsc（本 worktree 无 node_modules，跳过，转由组长环境跑）+ 人工核对 import/类型/icon/theme token。
- 动态（组长）：登录后访问 `/workbench`，确认双栏布局、点节点跳转、折叠、空/错态；长内容子页确认侧栏不退化；确认 `/market` `/codesets` 不受影响。
