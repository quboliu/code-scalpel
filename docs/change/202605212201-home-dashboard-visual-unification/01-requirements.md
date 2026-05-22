# 需求分析

## 文档信息

- Task ID: 202605212201-home-dashboard-visual-unification
- 日期: 2026-05-21
- 任务级别: A 级
- 任务类型: 首页与功能页视觉一致性调整

## 需求背景

用户反馈从主页 `http://192.168.67.3:3002/` 跳转到具体功能页，例如 `/codesets` 后，页面背景颜色以及菜单栏字体大小、粗细不一致，产生明显视觉割裂。用户要求全部以主页的背景色和菜单栏字体为准进行全局调整，并且中英文模式都要顾及。

## 目标

- 以主页背景色 `#fbfbf8` 为基准，统一 dashboard 全局页面底色。
- 以主页顶栏样式为基准，统一 dashboard 顶栏背景、边框和文字节奏。
- 保持 dashboard 顶级菜单当前完整入口，但菜单字体大小、粗细、行高与主页一致。
- 同时验证英文和中文模式下顶栏文字不溢出、不换行异常。
- 构建通过，并重新部署到 3002。

## 非目标

- 不修改路由结构或菜单入口数量。
- 不修改后端 API、数据库、认证逻辑或部署脚本。
- 不重构各业务页内部卡片和表单样式。
- 不新增搜索框或新功能。

## 输入输出

输入:

- 主页 `http://192.168.67.3:3002/`
- 功能页示例 `http://192.168.67.3:3002/codesets`
- 当前 `page.tsx`、`TopNavbar`、`ImmersiveLayout` 实现。

输出:

- dashboard 全局背景色对齐主页。
- dashboard 顶栏背景和边框对齐主页。
- dashboard 顶栏品牌和菜单字体对齐主页。
- 英文和中文模式下的浏览器验证截图与 computed style 记录。

## 影响范围

- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/components/layout/immersive-mode.tsx`
- `docs/change/202605212201-home-dashboard-visual-unification/*`

## 约束条件

- 必须先完成需求、现状、方案文档，再修改代码。
- 首页作为视觉基准，不反向修改首页风格。
- 中文模式下菜单更长，需检查顶栏在 1440px 宽度下是否仍可用。

## 风险点

- dashboard 菜单入口多于首页，完全复制首页 `gap-6` 可能导致中文模式拥挤。
- 全局背景变更会影响所有 dashboard 页面观感，但不影响业务逻辑。

## 验收标准

- dashboard 外层背景色与主页一致，为 `#fbfbf8`。
- dashboard 顶栏背景与主页一致，为 `#fbfbf8` 半透明背景。
- dashboard 品牌为 18px / 28px / 700。
- dashboard 顶级菜单为 16px / 24px / 600。
- 英文和中文模式下 `/codesets` 顶栏菜单可读，不发生明显溢出。
- `npm run build` 通过。
- 3002 重新启动并可访问。

