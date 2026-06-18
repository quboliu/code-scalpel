# 01 需求分析

## 背景

Cards 视图正在对标 Understand Anything。用户指出 drill in 后“返回上一层”能力很重要，并要求先把本地 UA 参考源码更新到 GitHub 最新版本，再基于最新版源码核查 UA 是否已有该能力。

## 目标

- 更新 `/home/quboliu/WorkSpace/Test/Understand-Anything` 到远端最新版本，并记录更新前后 commit。
- 基于最新版 UA 源码确认：
  - 点击节点进入下一层 / 节点详情后，是否有返回上一层或上一节点能力。
  - 返回能力是在 store、breadcrumb、NodeInfo、GraphView 还是其它组件中实现。
  - Cards 视图当前已有的“返回概览 / 返回包”能力和 UA 原生能力有哪些差距。
- 输出后续 Cards 适配建议。

## 非目标

- 本任务不直接改 Cards 功能代码。
- 本任务不改 UA 参考仓库源码，只更新本地 clone。
- 本任务不把 UA 源码复制进本仓库。

## 用户故事

作为 Cards 视图用户，我 drill in 到 layer、package、file 或 symbol 后，应能清楚地返回上一层或上一个查看对象，不因为深入探索而迷路。

## 验收

- UA 参考仓库更新结果明确，有 commit hash。
- UA 是否已有 drill-in 返回能力结论明确，有源码路径和实现证据。
- Cards 后续需要补什么能力结论明确。
