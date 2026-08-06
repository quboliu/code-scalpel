# 01 需求分析

## 文档信息

- Task ID: 202606180118-ua-cards-theme-menu
- 需求标题: Cards 主题菜单与持久化
- 日期: 2026-06-18
- 负责人: Codex

## 1. 背景

Cards Header 当前有月亮图标按钮，但它只是 toggle `documentElement` 上的 `ua-cards-alt-theme` class。代码库中没有任何 CSS 使用该 class，因此按钮实际没有视觉效果。对标 Understand Anything 的完整交互时，主题入口必须是真实可用、状态明确、可持久化的工具，而不是无效按钮。

## 2. 目标与非目标

目标：

- 将无效主题 toggle 替换成主题菜单。
- 支持至少三个主题：默认深色、浅色、对比增强。
- 主题选择写入 `localStorage`，刷新后保持。
- 用 `data-theme` 和 CSS 变量实现，不引入新依赖。
- 保持中英文文案。
- 部署到 3000 并通过真实浏览器验证。

非目标：

- 本轮不做系统主题自动跟随。
- 本轮不改 Map 视图主题。
- 本轮不引入复杂设计系统。

## 3. 用户故事

1. 作为用户，我点击主题按钮后能看到可选主题，而不是一个无反馈的月亮按钮。
2. 作为长时间读图用户，我能选择浅色或高对比主题来适应不同环境。
3. 作为回访用户，我刷新页面后主题保持上次选择。

## 4. 输入输出

- 输入：用户选择的 theme id。
- 输出：Cards root 的 `data-theme` 和 `localStorage` 中的主题值。

## 5. 影响范围

- Cards Header 主题入口。
- Cards root 主题变量。
- Cards locale 和 CSS。

## 6. 约束

- 不影响 Map 视图。
- 不影响 Cards 数据和布局。
- 不使用无效 class toggle。

## 7. 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 浅色主题局部对比不足 | 可读性下降 | 只改 CSS 变量，浏览器截图验证 |
| 主题状态与 DOM 不一致 | 用户困惑 | 单一 React state 控制 `data-theme` |
| 刷新不保持 | 功能不闭环 | Puppeteer 写入后 reload 验证 |

## 8. 验收标准

- 点击主题按钮出现主题菜单。
- 选择浅色后 Cards root 的 `data-theme` 变为 `light`。
- 刷新页面后仍保持浅色。
- 选择对比增强后 `data-theme` 变为 `contrast`。
- 构建、测试、部署、Puppeteer 冒烟通过。
