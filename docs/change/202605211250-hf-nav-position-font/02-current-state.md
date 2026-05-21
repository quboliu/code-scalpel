# 现状分析

## 文档信息

- Task ID: 202605211250-hf-nav-position-font
- 日期: 2026-05-21

## Hugging Face 调研来源

页面:

- `https://huggingface.co/`
- `https://huggingface.co/spaces`

截图:

- `screenshots/hf-home-nav.png`
- `screenshots/hf-spaces-nav.png`

结构化数据:

- `research/hf-nav-position-font.json`

## Hugging Face 顶栏结论

在 1440px 宽度下通过 Chromium computed style 读取:

- Header 高度: 65px。
- 字体栈: `"Source Sans Pro", ui-sans-serif, system-ui, sans-serif, ...`。
- Header、品牌、导航字体: 16px / 24px / 400。
- 字距: normal。
- 文字颜色: `rgb(0, 0, 0)`。
- 品牌链接 class 包含 `mr-5 lg:mr-6`，大屏右 margin 为 24px。
- 导航链接 class 包含 `px-2 py-0.5`，左右 padding 为 8px。

`/spaces` 顶栏在 1440px 下的坐标:

- 品牌 `Hugging Face`: x ≈ 88.5，宽 ≈ 141.5。
- 第一个导航 `Models`: x ≈ 603.3。
- `Spaces`: x ≈ 792.5。

Hugging Face 的导航位置受到中间搜索框影响，因此不能把 x 坐标原样搬到本项目；本任务只借鉴其“品牌后有明确留白、菜单不贴左”的布局气质。

## 当前项目现状

Dashboard 顶栏:

- 文件: `web/app/src/components/layout/top-navbar.tsx`。
- 品牌 `Code Scalpel`: 18px / 28px / 600。
- 顶级菜单普通项: 16px / 24px / 500。
- 当前菜单: 16px / 24px / 600。
- 菜单组紧跟 Advisor 图标和分隔线，用户希望整体再右移一点。

首页公开顶栏:

- 文件: `web/app/src/app/page.tsx`。
- 品牌 `Code Scalpel`: 18px / 28px / 600。
- 菜单普通项: 16px / 24px / 500。

## 已知问题

- 当前字体粗细不是 Hugging Face 顶栏的 400，而是做了额外强化。
- `Code Scalpel` 比 Hugging Face 顶栏品牌更大更粗。
- dashboard 顶级菜单位置偏左，不符合用户希望的右移。

## 受影响上下游

- 受影响: 首页公开顶栏、登录后 dashboard 顶栏。
- 不受影响: API、认证、数据流、数据库、Worker。

