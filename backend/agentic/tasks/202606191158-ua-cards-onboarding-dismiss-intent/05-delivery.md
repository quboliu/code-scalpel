# 05 交付总结

## 文档信息

- Task ID: 202606191158-ua-cards-onboarding-dismiss-intent
- 需求标题: Cards Onboarding 关闭意图对齐 UA
- 日期: 2026-06-19
- 负责人: Codex

## 交付状态

- 状态: 已完成并部署到 3000

## 摘要

- `CardsOnboardingOverlay` 已对齐 UA 原生 `onDismiss(remember)` 语义。
- Escape、背景点击、右上角 X 现在只临时关闭，不写入 dismissed。
- 不再显示、完成会持久写入 dismissed，已 dismissed 用户和手动 replay 行为保持兼容。
- Focused test、前端构建、3000 部署和真实浏览器冒烟均已通过。
