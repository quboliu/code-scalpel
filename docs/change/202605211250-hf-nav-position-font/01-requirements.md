# 需求分析

## 文档信息

- Task ID: 202605211250-hf-nav-position-font
- 日期: 2026-05-21
- 任务级别: A 级
- 任务类型: 前端顶栏布局与字体修正

## 需求背景

上一轮把顶栏品牌和菜单做了加粗强化，但用户反馈不符合预期。新的要求是参考 Hugging Face，尤其是 `https://huggingface.co/spaces` 的顶栏布局，把“代码集、文档集、图表集、SKILL 集、Agent 工作台、任务中心、绘图”等顶级菜单整体右移一点；字体大小和粗细不要再主观调整，而是完全照搬 `https://huggingface.co/` 的顶栏字体参数。

## 目标

- 调研 Hugging Face 首页和 Spaces 页顶栏的布局位置、字体大小、字重、行高和颜色。
- 将当前项目 dashboard 顶级菜单整体右移一点。
- 将 dashboard 顶栏品牌字和顶级菜单字体改回 Hugging Face 同款 `16px / 24px / 400`。
- 同步首页公开顶栏的品牌和菜单字体，避免首页与 dashboard 两套字体口径不一致。
- 构建通过并重新部署到 3002 供用户验证。

## 非目标

- 不重构顶栏信息架构。
- 不删除 Advisor 图标、语言切换或用户菜单。
- 不修改后端、数据库、认证逻辑或部署脚本。
- 不处理 npm audit 既有告警。

## 输入输出

输入:

- `https://huggingface.co/`
- `https://huggingface.co/spaces`
- 当前 `TopNavbar` 和首页公开顶栏实现。

输出:

- Hugging Face 顶栏截图与 computed style JSON。
- dashboard 顶级菜单右移。
- 顶栏品牌和菜单字体大小、粗细、行高回到 Hugging Face 参数。
- 3002 预览服务。

## 影响范围

- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/app/page.tsx`
- `docs/change/202605211250-hf-nav-position-font/*`

## 约束条件

- 必须先完成需求、现状、方案文档，再修改代码。
- 字体大小和字重以 Hugging Face computed style 为准，不再主观加粗。
- 需完成构建和浏览器级验证。

## 风险点

- 菜单整体右移后可能在较窄桌面宽度下更早挤压右侧用户区。
- 去掉 active 菜单字体加粗后，当前页识别度会降低，但这符合“照搬字体粗细”的要求。

## 验收标准

- Hugging Face 首页和 Spaces 顶栏调研产物已落盘。
- `Code Scalpel` 和顶级菜单 computed style 为 16px / 24px / 400。
- dashboard 顶级菜单相对上一版整体右移。
- `npm run build` 通过。
- 3002 启动可访问。

