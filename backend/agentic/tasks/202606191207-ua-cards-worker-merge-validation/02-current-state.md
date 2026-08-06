# 02 现状分析

## 文档信息

- Task ID: 202606191207-ua-cards-worker-merge-validation
- 需求标题: Cards 并行切片合并验证
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

| 文件/目录 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `scripts/verify-ua-cards-parity.cjs` | Cards live smoke 脚本 | 已由 worker 新增 |
| `CardsProjectOverviewPanel.tsx` | Project Overview 面板 | 已由 worker 修改 |
| `cardsModel.ts` | Cards graph model | 已由 worker 修改 |
| `geojsonApi.ts` | Map GeoJSON 类型 | 已由 worker 修改 |

## 2. 当前数据流 / 调用链

```text
Map GeoJSON properties.project
  -> buildUaCardsModel parseProjectMeta
  -> CardsGraphModel.project
  -> ProjectOverviewPanel 优先展示真实 meta
```

```text
scripts/verify-ua-cards-parity.cjs
  -> API auth / projects
  -> Chromium 打开 /codesets/<id>/graph?view=cards
  -> 验证 canvas / files / knowledge / learn / filter
```

## 3. 当前实现机制

- 两个 worker 分支均已在独立 worktree clean 状态提交。
- 主分支已有 Learn Markdown 与 Onboarding 意图对齐两个新提交。

## 4. 已知问题

- Project Overview 真实 meta 展示依赖后端是否提供 `properties.project`。
- live smoke 对目标 codeset 的数据完整度有要求：需要文件、knowledge 节点和 tour。

## 5. 现状结论

- 当前方案是否满足需求: 可合并验证。
- 主要缺口: 需要 main 上统一测试、构建、部署和 live smoke。
- 后续设计重点: 保持合并顺序可追踪，验证失败时给出症状级证据。
