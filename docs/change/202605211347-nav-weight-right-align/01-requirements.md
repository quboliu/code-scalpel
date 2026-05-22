# 需求分析

## 文档信息

- Task ID: 202605211347-nav-weight-right-align
- 日期: 2026-05-21
- 任务级别: A 级
- 任务类型: 顶栏菜单字重与横向布局优化

## 需求背景

用户反馈上一轮顶栏调整仍不符合预期：字体仍不够粗，顶层功能菜单整体布局仍太靠左或偏居中，不够靠右。用户在 `/home/quboliu/WorkSpace/DataVolume/tmp-to-test` 目录新增了一张 Hugging Face 顶栏截图，要求参考该截图继续修改并部署到 3002。

## 目标

- 以最新 Hugging Face 顶栏截图为参考，强化 `Code Scalpel` 品牌字重。
- 强化顶级功能菜单字重，让菜单比当前 `400` 更清晰。
- 将 dashboard 顶级功能菜单在桌面宽度下明显右移，而不是只移动 20px。
- 同步首页公开顶栏的品牌和菜单字重，避免入口风格割裂。
- 构建通过并重新部署到 3002。

## 非目标

- 不新增真实全局搜索功能。
- 不改变路由、权限、后端接口或数据库。
- 不重构顶栏信息架构。
- 不处理 npm audit 既有告警。

## 输入输出

输入:

- `/home/quboliu/WorkSpace/DataVolume/tmp-to-test/PixPin_2026-05-22_01-46-41.png`
- Hugging Face live 顶栏 computed style。
- 当前 `TopNavbar` 与首页顶栏实现。

输出:

- 顶栏品牌更粗。
- 顶级菜单更粗。
- dashboard 菜单组更明显靠右。
- 3002 预览服务。

## 影响范围

- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/app/page.tsx`
- `docs/change/202605211347-nav-weight-right-align/*`

## 约束条件

- 必须先完成需求、现状和方案文档，再修改代码。
- 不引入不可用的假搜索框。
- 右移需兼顾 1440px 常见桌面宽度，避免挤压右侧语言和用户区。

## 风险点

- 菜单右移过多会在较窄桌面宽度下挤压右侧工具区。
- 字重加粗后会偏离此前 computed style 的 400，但这是用户最新明确反馈。

## 验收标准

- dashboard 菜单组在 1440px 下 x 坐标明显大于上一版约 237px。
- dashboard 菜单字体为 16px / 24px / 600。
- 品牌字为 18px / 28px / 700。
- `npm run build` 通过。
- 3002 重启后可访问。

